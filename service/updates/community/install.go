package community

import (
	"context"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"github.com/safing/portmaster/base/log"
	"github.com/safing/portmaster/base/utils"
	"github.com/safing/portmaster/service/updates"
)

// InstallOptions controls an installation.
type InstallOptions struct {
	// Confirm must be set to true; this is what makes an accidental trigger
	// impossible.
	Confirm bool
	// Tag optionally pins the release to install. If set and the latest release
	// has a different tag, the installation is refused.
	Tag string
}

// InstallResult describes a successful installation.
type InstallResult struct {
	// Version is the version that was installed.
	Version string `json:"version"`
	// BackupDir is the directory holding the previous files.
	BackupDir string `json:"backupDir"`
	// Files lists the replaced files.
	Files []InstalledFile `json:"files"`
	// RestartRequired is always true: the core has to be restarted.
	RestartRequired bool `json:"restartRequired"`
}

// InstalledFile describes a single replaced file.
type InstalledFile struct {
	// Name is the file name in the binary directory.
	Name string `json:"name"`
	// SHA256 is the verified checksum of the new file.
	SHA256 string `json:"sha256"`
	// BackupPath is where the previous version was saved, empty if there was no
	// previous file.
	BackupPath string `json:"backupPath,omitempty"`
}

// staged install state.
const (
	stagedSuffix = ".ru-update"
	oldSuffix    = ".ru-old"
)

// installLock serializes installations within this process.
//
// Without it two concurrent Install calls (a double click in the UI, the retry
// of a frontend request that timed out, a second client) download into the same
// staging files, verify the bytes the other call is writing and swap the same
// targets through the same ".ru-old" path. The result is a mixed pair of
// portmaster.zip and portmaster-core.exe, sometimes a missing file - and the
// call that reported success is not the one whose files are in place.
//
// The mutex is held for the whole installation, so the rollback of a failed
// swap also runs under it.
var installLock sync.Mutex

// crossProcessInstallLock is the OS-level half of the guard: it keeps a second
// core process - the Windows service and a manually started portmaster-core.exe,
// say - out of the installation, which the mutex above cannot see. The kernel
// drops the lock with the process that holds it, so a crash cannot block
// installations for good.
var crossProcessInstallLock installFileLock

type stagedFile struct {
	file InstallFile

	targetPath string
	tmpPath    string
	oldPath    string
	backupPath string

	hadOriginal bool
	// movedAside is set as soon as the current file was renamed to oldPath.
	// Only then may the rollback rename it back.
	movedAside bool
	swapped    bool
}

// Install downloads, verifies and installs the latest community release.
//
// Only the whitelisted files portmaster.zip and portmaster-core.exe are
// touched. The previous files are copied to the backup directory before they
// are replaced; the restart of the core is left to the caller.
func Install(ctx context.Context, channel string, opts InstallOptions) (*InstallResult, error) {
	if channel != ChannelCommunity {
		return nil, fmt.Errorf("%w: %q", ErrNotCommunityChannel, channel)
	}
	if !opts.Confirm {
		return nil, ErrConfirmationRequired
	}

	cfg := CurrentConfig()
	if cfg.BinDir == "" {
		return nil, errors.New("community updates: no binary directory configured")
	}
	if cfg.BackupDir == "" {
		return nil, errors.New("community updates: no backup directory configured")
	}

	// Only one installation at a time. TryLock fails fast instead of queueing:
	// the second caller gets a clear "already running" answer (HTTP 409) instead
	// of waiting for a download it did not ask for and then racing with the
	// first one.
	if !installLock.TryLock() {
		return nil, ErrInstallInProgress
	}
	defer installLock.Unlock()

	// The mutex only covers this process. Another portmaster-core would stage
	// into the same binary directory and swap the same targets, so the critical
	// section is additionally guarded by an OS file lock in the data directory.
	// Both locks are held for everything that follows - the download, the backup,
	// the swap and the rollback - and both are released on every exit, including
	// a panic.
	lockPath, err := installLockPath(cfg)
	if err != nil {
		return nil, err
	}
	if err := crossProcessInstallLock.acquire(lockPath); err != nil {
		return nil, err
	}
	defer crossProcessInstallLock.release()

	// Remove the staging files of a crashed earlier run before anything else:
	// they are not part of this run and must not be mistaken for its downloads.
	cleanStaleStaging(cfg.BinDir)

	// Ставим только по свежему ответу API: кэш нужен, чтобы показать обновление,
	// но решение «что именно ставить» не должно опираться на документ, которому
	// мог ответить 304 устаревший край CDN сразу после публикации релиза.
	freshCfg := cfg
	freshCfg.CacheFile = ""
	status, err := checkWithConfig(ctx, channel, freshCfg)
	if err != nil {
		return nil, err
	}

	// Никогда не ставим по устаревшему ответу. Статус помечается Stale, когда
	// GitHub ответил 403/429 (исчерпан лимит адреса) или недоступен, и релиз
	// описан по-старому: из кэша или из алиаса manifest.json на крае CDN.
	// Такой документ может отставать от того, что пользователь видел в UI, а
	// манифест приносит и тег, и суммы, поэтому согласованность внутри него
	// ничего не доказывает. Честнее отказать: повтор сработает, когда лимит
	// восстановится (HTTP 503).
	if status.Stale {
		return nil, fmt.Errorf("%w: %s", ErrStaleRelease, staleReasonText(status))
	}

	if opts.Tag != "" && status.Tag != opts.Tag {
		return nil, fmt.Errorf("community updates: latest release is %q, not the requested %q", status.Tag, opts.Tag)
	}
	if !status.IsNewer {
		return nil, fmt.Errorf("%w: %s", ErrNothingToInstall, status.AvailableVersion)
	}
	if status.ManifestURL == "" {
		return nil, fmt.Errorf("%w: release %s has no manifest asset", ErrInvalidManifest, status.Tag)
	}

	// The manifest is a small document: it keeps the short operation budget, not
	// the download budget of the artifacts.
	manifestCtx, cancelManifest := context.WithTimeout(ctx, cfg.Timeout)
	manifestData, err := getLimited(manifestCtx, cfg, status.ManifestURL, maxManifestSize, true)
	cancelManifest()
	if err != nil {
		return nil, fmt.Errorf("community updates: failed to fetch manifest: %w", err)
	}
	manifest, err := ParseManifest(manifestData)
	if err != nil {
		return nil, err
	}
	if err := manifest.matchesRelease(status); err != nil {
		return nil, err
	}

	plan, err := manifest.InstallPlan(cfg.AllowedHosts)
	if err != nil {
		return nil, err
	}

	backupDir, err := ensureBackupDir(cfg.BackupDir, status.CurrentVersion)
	if err != nil {
		return nil, err
	}

	staged := make([]*stagedFile, 0, len(plan))
	for _, file := range plan {
		staged = append(staged, &stagedFile{
			file:       file,
			targetPath: filepath.Join(cfg.BinDir, file.Name),
			backupPath: filepath.Join(backupDir, file.Name),
		})
	}

	// Phase 1: download and verify everything. Nothing is replaced yet, so a
	// failure here leaves the installation untouched.
	//
	// Every artifact gets its own download budget. A single budget for the whole
	// installation used to cap ~46 MB at two minutes, which needs a sustained
	// ~3 Mbit/s: on a slower line the update could not be installed at all.
	downloadTimeout := cfg.DownloadTimeout
	if downloadTimeout <= 0 {
		downloadTimeout = DefaultDownloadTimeout
	}
	for _, stagedFile := range staged {
		downloadCtx, cancelDownload := context.WithTimeout(ctx, downloadTimeout)
		err := stagedFile.download(downloadCtx, cfg)
		cancelDownload()
		if err != nil {
			cleanupStaged(staged)
			return nil, err
		}
	}

	// Phase 2: back up the current files.
	for _, stagedFile := range staged {
		if err := stagedFile.backup(); err != nil {
			cleanupStaged(staged)
			return nil, err
		}
	}

	// Phase 3: swap the files. If a swap fails, everything swapped so far is
	// restored.
	for _, stagedFile := range staged {
		if err := stagedFile.swap(); err != nil {
			rollbackErr := rollbackStaged(staged)
			if rollbackErr != nil {
				return nil, errors.Join(
					err,
					fmt.Errorf(
						"community updates: the rollback failed too, the binary directory may be inconsistent: %w",
						rollbackErr,
					),
				)
			}
			return nil, err
		}
	}

	// The renamed-away files can still be locked (the running core service),
	// so removal is best effort.
	for _, stagedFile := range staged {
		if stagedFile.oldPath != "" {
			if err := os.Remove(stagedFile.oldPath); err != nil && !errors.Is(err, fs.ErrNotExist) {
				log.Debugf("community updates: failed to remove %s: %s", stagedFile.oldPath, err)
			}
		}
	}

	result := &InstallResult{
		Version:         status.AvailableVersion,
		BackupDir:       backupDir,
		RestartRequired: true,
	}
	for _, stagedFile := range staged {
		result.Files = append(result.Files, InstalledFile{
			Name:       stagedFile.file.Name,
			SHA256:     stagedFile.file.SHA256,
			BackupPath: stagedFile.backupPath,
		})
	}

	statusLock.Lock()
	if lastStatus != nil {
		lastStatus.InstalledVersion = status.AvailableVersion
		lastStatus.IsNewer = false
	}
	statusLock.Unlock()

	log.Infof(
		"community updates: installed %s (backup in %s), restart required",
		result.Version, result.BackupDir,
	)

	return result, nil
}

// matchesRelease verifies that the manifest belongs to the given release.
func (m *Manifest) matchesRelease(status *Status) error {
	remote, err := ParseVersion(status.Tag)
	if err != nil {
		return fmt.Errorf("community updates: unsupported release tag: %w", err)
	}

	manifestVersion, err := ParseVersion(m.Version)
	if err != nil {
		return fmt.Errorf("%w: version %q: %s", ErrInvalidManifest, m.Version, err)
	}
	// Version манифеста — это версия апстрима ("2.2.9"), без русской ревизии: ревизия
	// живёт в теге релиза и в RusManifest. Поэтому сравниваем только номер версии,
	// иначе манифест "2.2.9" никогда не подошёл бы к тегу "v2.2.9-r7".
	if manifestVersion.Number == nil || remote.Number == nil ||
		manifestVersion.Number.Compare(remote.Number) != 0 {
		return fmt.Errorf(
			"%w: manifest version %q does not match release tag %q",
			ErrInvalidManifest, m.Version, status.Tag,
		)
	}
	// Если манифест всё-таки указывает ревизию в Version ("2.2.9-r2"), она должна
	// совпадать с тегом: иначе это манифест другого релиза.
	if manifestVersion.Revision != 0 && remote.Revision != 0 && manifestVersion.Revision != remote.Revision {
		return fmt.Errorf(
			"%w: manifest version %q does not match release tag %q",
			ErrInvalidManifest, m.Version, status.Tag,
		)
	}
	if m.RusManifest.Tag != "" && m.RusManifest.Tag != status.Tag {
		return fmt.Errorf(
			"%w: manifest tag %q does not match release tag %q",
			ErrInvalidManifest, m.RusManifest.Tag, status.Tag,
		)
	}
	if m.RusManifest.Revision != 0 && remote.Revision != 0 && m.RusManifest.Revision != remote.Revision {
		return fmt.Errorf(
			"%w: manifest revision %d does not match release tag %q",
			ErrInvalidManifest, m.RusManifest.Revision, status.Tag,
		)
	}

	return nil
}

// download fetches the file to a staging file next to the target and verifies
// its checksum.
//
// The staging file name is created with os.CreateTemp, so it is unique in the
// binary directory: should two installations ever run at once (a process that
// does not share this process' data directory, or a staging file left behind by
// the lock), they cannot write, verify or clean up each other's bytes.
func (s *stagedFile) download(ctx context.Context, cfg Config) error {
	tmpFile, err := os.CreateTemp(filepath.Dir(s.targetPath), s.file.Name+"-*"+stagedSuffix)
	if err != nil {
		return fmt.Errorf("community updates: failed to create a staging file for %s: %w", s.file.Name, err)
	}
	s.tmpPath = tmpFile.Name()
	if closeErr := tmpFile.Close(); closeErr != nil {
		s.discardStaging()
		return fmt.Errorf("community updates: failed to create a staging file for %s: %w", s.file.Name, closeErr)
	}

	if err := downloadFile(ctx, cfg, s.file, s.tmpPath, maxArtifactSize); err != nil {
		s.discardStaging()
		return fmt.Errorf("community updates: failed to download %s: %w", s.file.Name, err)
	}

	info, err := os.Stat(s.tmpPath)
	if err != nil {
		s.discardStaging()
		return fmt.Errorf("community updates: failed to stat %s: %w", s.file.Name, err)
	}
	if s.file.Size > 0 && info.Size() != s.file.Size {
		s.discardStaging()
		return fmt.Errorf(
			"community updates: %s has size %d, expected %d",
			s.file.Name, info.Size(), s.file.Size,
		)
	}

	if err := updates.CheckSHA256SumFile(s.tmpPath, s.file.SHA256); err != nil {
		s.discardStaging()
		return fmt.Errorf("community updates: %s failed verification: %w", s.file.Name, err)
	}

	return nil
}

// discardStaging removes the staging file of this run, if there is one.
func (s *stagedFile) discardStaging() {
	if s.tmpPath == "" {
		return
	}
	_ = os.Remove(s.tmpPath)
	s.tmpPath = ""
}

// backup copies the current file to the backup directory.
func (s *stagedFile) backup() error {
	_, err := os.Stat(s.targetPath)
	switch {
	case err == nil:
		// Keep an existing snapshot. The version directory is named after the
		// running version, so installing the same release again (a failed core
		// restart, a crash between the two swaps, a retry after a locked file)
		// would overwrite the only copy of the previous version with the file
		// that is already updated - and the renamed-away original is removed
		// afterwards, so the documented manual rollback would have nothing left.
		existing, statErr := os.Stat(s.backupPath)
		switch {
		case statErr == nil && existing.Mode().IsRegular():
			s.hadOriginal = true
			return nil
		case statErr == nil:
			return fmt.Errorf(
				"community updates: backup path %q of %s is not a regular file",
				s.backupPath, s.file.Name,
			)
		case !errors.Is(statErr, fs.ErrNotExist):
			return fmt.Errorf("community updates: failed to stat the backup of %s: %w", s.file.Name, statErr)
		}

		if err := utils.CopyFileAtomic(s.backupPath, s.targetPath, nil); err != nil {
			return fmt.Errorf("community updates: failed to back up %s: %w", s.file.Name, err)
		}
		s.hadOriginal = true
		return nil
	case errors.Is(err, fs.ErrNotExist):
		// Fresh installation: nothing to back up.
		return nil
	default:
		return fmt.Errorf("community updates: failed to stat %s: %w", s.targetPath, err)
	}
}

// swap replaces the target file with the downloaded file.
//
// Windows does not allow replacing a running executable in place, but it does
// allow renaming it away. So the current file is renamed to a sibling path and
// the verified temporary file is renamed into place, which is the same
// rename-based swap the upstream updater uses.
func (s *stagedFile) swap() error {
	if s.hadOriginal {
		// The previous file is renamed to a sibling path. The name is derived
		// from the target, so the restore of a previous run can find it - and the
		// install lock guarantees that no other installation of this process is
		// using it at the same time.
		s.oldPath = s.targetPath + oldSuffix
		_ = os.Remove(s.oldPath)

		if err := os.Rename(s.targetPath, s.oldPath); err != nil {
			// Nothing was moved: oldPath is not ours, so it must not be used
			// for a restore either.
			s.oldPath = ""
			return fmt.Errorf("community updates: failed to move %s aside: %w", s.file.Name, err)
		}
		s.movedAside = true
	}

	if err := os.Rename(s.tmpPath, s.targetPath); err != nil {
		activateErr := fmt.Errorf("community updates: failed to activate %s: %w", s.file.Name, err)
		if s.movedAside {
			if restoreErr := os.Rename(s.oldPath, s.targetPath); restoreErr != nil {
				// Both renames failed. This is not a log line: the caller has to
				// know that the previous file is now at oldPath instead of the
				// target path.
				return errors.Join(
					activateErr,
					fmt.Errorf("community updates: failed to restore the previous %s: %w", s.file.Name, restoreErr),
				)
			}
			// The previous file is back where it belongs; the rollback must not
			// rename a path that no longer exists.
			s.movedAside = false
		}
		return activateErr
	}

	// The staging file became the target file: there is nothing left to clean up
	// under the staging name.
	s.tmpPath = ""
	s.swapped = true
	return nil
}

func cleanupStaged(staged []*stagedFile) {
	for _, stagedFile := range staged {
		stagedFile.discardStaging()
	}
}

// rollbackStaged restores the files that were already replaced.
//
// It runs with the install lock held and returns everything that went wrong
// instead of logging it: a rollback that failed leaves the binary directory in a
// mixed state, and the caller has to report that instead of a plain "swap
// failed".
func rollbackStaged(staged []*stagedFile) error {
	// Restore in reverse order.
	//
	// Only paths that this installation created are touched: if the swap failed
	// before the rename, oldPath does not belong to this run and may hold an
	// unrelated leftover from an earlier run. Renaming that over the installed
	// file would replace a verified binary with an unverified one.
	var rollbackErrs []error
	for i := len(staged) - 1; i >= 0; i-- {
		stagedFile := staged[i]
		if stagedFile.swapped {
			if err := os.Remove(stagedFile.targetPath); err != nil && !errors.Is(err, fs.ErrNotExist) {
				rollbackErrs = append(rollbackErrs, fmt.Errorf(
					"failed to remove the freshly installed %s: %w", stagedFile.file.Name, err,
				))
			}
			stagedFile.swapped = false
		}
		if stagedFile.movedAside {
			if err := os.Rename(stagedFile.oldPath, stagedFile.targetPath); err != nil {
				rollbackErrs = append(rollbackErrs, fmt.Errorf(
					"failed to restore the previous %s from %s: %w",
					stagedFile.file.Name, stagedFile.oldPath, err,
				))
			}
			stagedFile.movedAside = false
		}
		stagedFile.discardStaging()
	}

	return errors.Join(rollbackErrs...)
}

// downloadFile downloads file to path with a size limit.
//
// The URLs of the manifest are mirrors: 3.2 of docs/UPDATE-CHANNEL.md allows
// more than one, and a host that is unreachable must not fail the installation
// while a working mirror is announced right behind it. The last error is
// returned when no URL works.
func downloadFile(ctx context.Context, cfg Config, file InstallFile, path string, limit int64) error {
	urls := file.URLs
	if len(urls) == 0 && file.URL != "" {
		urls = []string{file.URL}
	}
	if len(urls) == 0 {
		return fmt.Errorf("%w: %s has no download URL", ErrInvalidDownloadURL, file.Name)
	}

	var lastErr error
	for _, rawURL := range urls {
		lastErr = downloadFromURL(ctx, cfg, file, rawURL, path, limit)
		if lastErr == nil {
			return nil
		}
		// A deadline or a cancelled request will not get better with the next
		// mirror; only a transport or status error may.
		if ctx.Err() != nil {
			break
		}
	}

	return lastErr
}

// downloadFromURL downloads a single URL, truncating path first.
func downloadFromURL(ctx context.Context, cfg Config, file InstallFile, rawURL, path string, limit int64) error {
	if err := validateDownloadURL(rawURL, cfg.AllowedHosts); err != nil {
		return err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, http.NoBody)
	if err != nil {
		return fmt.Errorf("%s: failed to create request: %w", file.Name, err)
	}
	req.Header.Set("User-Agent", cfg.UserAgent)
	req.Header.Set("Accept", "application/octet-stream")

	resp, err := cfg.client().Do(req)
	if err != nil {
		return fmt.Errorf("%s: request failed: %w", file.Name, err)
	}
	defer func() { _ = resp.Body.Close() }()

	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf(
			"%s: %s answered %d: %s",
			file.Name, req.URL.Host, resp.StatusCode, readErrorBody(resp.Body),
		)
	}
	if resp.ContentLength > limit {
		return fmt.Errorf(
			"%s: the download announces %d bytes, which is above the limit of %d bytes",
			file.Name, resp.ContentLength, limit,
		)
	}

	tmpFile, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644) //nolint:gosec
	if err != nil {
		return fmt.Errorf("%s: failed to create the staging file: %w", file.Name, err)
	}

	written, copyErr := io.Copy(tmpFile, io.LimitReader(resp.Body, limit+1))
	closeErr := tmpFile.Close()
	switch {
	case copyErr != nil:
		// The message has to say what happened to the transfer: a slow line that
		// ran out of its budget and a server that broke off look the same
		// otherwise, and the user cannot tell whether to retry or to complain.
		if ctxErr := ctx.Err(); ctxErr != nil {
			return fmt.Errorf(
				"%s: download stopped after %d of at most %d bytes (%s): %w",
				file.Name, written, limit, describeContextTimeout(ctxErr, cfg), ctxErr,
			)
		}
		return fmt.Errorf(
			"%s: transfer failed after %d of at most %d bytes: %w",
			file.Name, written, limit, copyErr,
		)
	case closeErr != nil:
		return fmt.Errorf("%s: failed to write the staging file: %w", file.Name, closeErr)
	case written > limit:
		return fmt.Errorf(
			"%s: the file is larger than the limit of %d bytes (read %d bytes)",
			file.Name, limit, written,
		)
	}

	return nil
}

// describeContextTimeout names the budget that ran out, so the error text says
// which limit to raise or how fast the line has to be.
func describeContextTimeout(ctxErr error, cfg Config) string {
	switch {
	case errors.Is(ctxErr, context.DeadlineExceeded):
		budget := cfg.DownloadTimeout
		if budget <= 0 {
			budget = DefaultDownloadTimeout
		}
		return fmt.Sprintf(
			"the download budget of %s ran out",
			budget,
		)
	case errors.Is(ctxErr, context.Canceled):
		return "the request was cancelled"
	default:
		return "the context ended"
	}
}

// cleanStaleStaging removes the staging files of a crashed earlier run.
//
// It only touches this package's own staging suffix; every other file of the
// binary directory is left alone. Failures are not fatal: a stale file that
// cannot be removed only costs a few bytes, and a locked one is reported by the
// installation itself.
func cleanStaleStaging(dir string) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		log.Debugf("community updates: failed to look for stale staging files in %s: %s", dir, err)
		return
	}
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), stagedSuffix) {
			continue
		}
		path := filepath.Join(dir, entry.Name())
		if err := os.Remove(path); err != nil && !errors.Is(err, fs.ErrNotExist) {
			log.Debugf("community updates: failed to remove the stale staging file %s: %s", path, err)
		}
	}
}

// staleReasonText explains why the release could not be confirmed.
func staleReasonText(status *Status) string {
	if status.LastError != "" {
		return status.LastError
	}
	return "the latest release could not be confirmed right now"
}
