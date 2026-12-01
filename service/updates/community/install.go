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

	installCtx, cancel := context.WithTimeout(ctx, cfg.Timeout)
	defer cancel()

	// Ставим только по свежему ответу API: кэш нужен, чтобы показать обновление,
	// но решение «что именно ставить» не должно опираться на документ, которому
	// мог ответить 304 устаревший край CDN сразу после публикации релиза.
	freshCfg := cfg
	freshCfg.CacheFile = ""
	status, err := checkWithConfig(installCtx, channel, freshCfg)
	if err != nil {
		return nil, err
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

	manifestData, err := getLimited(installCtx, cfg, status.ManifestURL, maxManifestSize, true)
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
			tmpPath:    filepath.Join(cfg.BinDir, file.Name+stagedSuffix),
			backupPath: filepath.Join(backupDir, file.Name),
		})
	}

	// Phase 1: download and verify everything. Nothing is replaced yet, so a
	// failure here leaves the installation untouched.
	for _, stagedFile := range staged {
		if err := stagedFile.download(installCtx, cfg); err != nil {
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
			rollbackStaged(staged)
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

// download fetches the file to a temporary file next to the target and verifies
// its checksum.
func (s *stagedFile) download(ctx context.Context, cfg Config) error {
	_ = os.Remove(s.tmpPath)

	if err := downloadFile(ctx, cfg, s.file.URL, s.tmpPath, maxArtifactSize); err != nil {
		_ = os.Remove(s.tmpPath)
		return fmt.Errorf("community updates: failed to download %s: %w", s.file.Name, err)
	}

	info, err := os.Stat(s.tmpPath)
	if err != nil {
		_ = os.Remove(s.tmpPath)
		return fmt.Errorf("community updates: failed to stat %s: %w", s.file.Name, err)
	}
	if s.file.Size > 0 && info.Size() != s.file.Size {
		_ = os.Remove(s.tmpPath)
		return fmt.Errorf(
			"community updates: %s has size %d, expected %d",
			s.file.Name, info.Size(), s.file.Size,
		)
	}

	if err := updates.CheckSHA256SumFile(s.tmpPath, s.file.SHA256); err != nil {
		_ = os.Remove(s.tmpPath)
		return fmt.Errorf("community updates: %s failed verification: %w", s.file.Name, err)
	}

	return nil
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
		if s.movedAside {
			if restoreErr := os.Rename(s.oldPath, s.targetPath); restoreErr != nil {
				log.Errorf("community updates: failed to restore %s: %s", s.file.Name, restoreErr)
			}
		}
		return fmt.Errorf("community updates: failed to activate %s: %w", s.file.Name, err)
	}

	s.swapped = true
	return nil
}

func cleanupStaged(staged []*stagedFile) {
	for _, stagedFile := range staged {
		_ = os.Remove(stagedFile.tmpPath)
	}
}

func rollbackStaged(staged []*stagedFile) {
	// Restore in reverse order.
	//
	// Only paths that this installation created are touched: if the swap failed
	// before the rename, oldPath does not belong to this run and may hold an
	// unrelated leftover from an earlier run. Renaming that over the installed
	// file would replace a verified binary with an unverified one.
	for i := len(staged) - 1; i >= 0; i-- {
		stagedFile := staged[i]
		if stagedFile.swapped {
			_ = os.Remove(stagedFile.targetPath)
		}
		if stagedFile.movedAside {
			if err := os.Rename(stagedFile.oldPath, stagedFile.targetPath); err != nil {
				log.Errorf("community updates: failed to restore %s: %s", stagedFile.file.Name, err)
			}
		}
		_ = os.Remove(stagedFile.tmpPath)
	}
}

// downloadFile downloads rawURL to path with a size limit.
func downloadFile(ctx context.Context, cfg Config, rawURL, path string, limit int64) error {
	if err := validateDownloadURL(rawURL, cfg.AllowedHosts); err != nil {
		return err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, http.NoBody)
	if err != nil {
		return fmt.Errorf("failed to create request: %w", err)
	}
	req.Header.Set("User-Agent", cfg.UserAgent)
	req.Header.Set("Accept", "application/octet-stream")

	resp, err := cfg.client().Do(req)
	if err != nil {
		return fmt.Errorf("request failed: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("unexpected status code %d: %s", resp.StatusCode, readErrorBody(resp.Body))
	}
	if resp.ContentLength > limit {
		return fmt.Errorf("file is larger than the limit of %d bytes", limit)
	}

	file, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644) //nolint:gosec
	if err != nil {
		return fmt.Errorf("failed to create file: %w", err)
	}

	written, copyErr := io.Copy(file, io.LimitReader(resp.Body, limit+1))
	closeErr := file.Close()
	switch {
	case copyErr != nil:
		return fmt.Errorf("failed to write file: %w", copyErr)
	case closeErr != nil:
		return fmt.Errorf("failed to write file: %w", closeErr)
	case written > limit:
		return fmt.Errorf("file is larger than the limit of %d bytes", limit)
	}

	return nil
}
