package updates

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"syscall"

	"github.com/safing/portmaster/base/log"
	"github.com/safing/portmaster/base/utils"
)

func (u *Updater) upgrade(downloader *Downloader, ignoreVersion bool) error {
	// Lock index for the upgrade.
	u.indexLock.Lock()
	defer u.indexLock.Unlock()

	// Check if we should upgrade at all.
	if !ignoreVersion && u.index != nil {
		if err := u.index.ShouldUpgradeTo(downloader.index); err != nil {
			return fmt.Errorf("cannot upgrade: %w", ErrNoUpdateAvailable)
		}
	}

	// If we are running in a UI instance, we need to unload the UI assets
	if u.instance != nil {
		u.instance.UI().EnableUpgradeLock()
		defer u.instance.UI().DisableUpgradeLock()
	}

	// Execute the upgrade.
	upgradeError := u.upgradeMoveFiles(downloader)
	if upgradeError == nil {
		// Files upgraded successfully.
		// Applying post-upgrade tasks, if any.
		upgradeError = u.applyPostUpgradeCommands()
	}

	if upgradeError == nil {
		return nil
	}

	// Attempt to recover from failed upgrade.
	recoveryErr := u.recoverFromFailedUpgrade()
	if recoveryErr == nil {
		return fmt.Errorf("upgrade failed, but recovery was successful: %w", upgradeError)
	}

	// Recovery failed too.
	return fmt.Errorf("upgrade (including recovery) failed: %w", upgradeError)
}

func (u *Updater) upgradeMoveFiles(downloader *Downloader) error {
	// Important:
	// We assume that the downloader has done its job and all artifacts are verified.
	// Files will just be moved here.
	// In case the files are copied, they are verified in the process.

	// Reset purge directory, so that we can do a clean rollback later.
	// Leftovers that cannot be removed (because they are locked or because we are
	// not allowed to delete them) are logged and skipped: they must not prevent
	// the upgrade. They will be retried during a later run.
	u.removeDirectoryTree(u.cfg.PurgeDirectory) //nolint:errcheck // Only real I/O errors are returned, and those are surfaced below.
	err := ensureDirectory(u.cfg.PurgeDirectory, utils.PublicReadExecPermission)
	if err != nil {
		return fmt.Errorf("failed to create purge directory: %w", err)
	}

	// Move current version files into purge folder.
	if u.index != nil {
		log.Debugf("updates/%s: removing the old version (v%s from %s)", u.cfg.Name, u.index.Version, u.index.Published)
	}
	files, err := os.ReadDir(u.cfg.Directory)
	if err != nil {
		if !errors.Is(err, os.ErrNotExist) {
			return fmt.Errorf("read current directory: %w", err)
		}
		err := ensureDirectory(u.cfg.PurgeDirectory, utils.PublicReadExecPermission)
		if err != nil {
			return fmt.Errorf("create current directory: %w", err)
		}
	} else {
		// Move files.
		for _, file := range files {
			// Check if file is ignored.
			if slices.Contains(u.cfg.Ignore, file.Name()) {
				continue
			}
			// ignore PurgeDirectory itself
			if strings.EqualFold(u.cfg.PurgeDirectory, filepath.Join(u.cfg.Directory, file.Name())) {
				continue
			}

			// Otherwise, move file to purge dir.
			src := filepath.Join(u.cfg.Directory, file.Name())
			dst := filepath.Join(u.cfg.PurgeDirectory, file.Name())
			err := u.moveFile(src, dst, "", utils.PublicReadPermission)
			if err != nil {
				// A file that cannot be moved to the purge directory - because it is
				// locked by another process or because we are not allowed to modify
				// it - only loses the rollback capability for itself. Moving the new
				// version of the file into place below will report the authoritative
				// error for it, and recovery still restores everything that was
				// moved successfully.
				if isLockedOrPermissionError(err) {
					log.Warningf("updates/%s: cannot move %s to the purge directory, continuing without a rollback copy of it: %s", u.cfg.Name, file.Name(), err)
					continue
				}
				return fmt.Errorf("failed to move current file %s to purge dir: %w", file.Name(), err)
			}
		}
	}

	// Move the new index file into main directory.
	log.Debugf("updates/%s: installing the new version (v%s from %s)", u.cfg.Name, downloader.index.Version, downloader.index.Published)
	src := filepath.Join(u.cfg.DownloadDirectory, u.cfg.IndexFile)
	dst := filepath.Join(u.cfg.Directory, u.cfg.IndexFile)
	err = u.moveFile(src, dst, "", utils.PublicReadPermission)
	if err != nil {
		return fmt.Errorf("failed to move index file to %s: %w", dst, err)
	}

	// Move downloaded files to the current version folder.
	for _, artifact := range downloader.index.Artifacts {
		src = filepath.Join(u.cfg.DownloadDirectory, artifact.Filename)
		dst = filepath.Join(u.cfg.Directory, artifact.Filename)
		err = u.moveFile(src, dst, artifact.SHA256, artifact.GetFileMode())
		if err != nil {
			if isLockedOrPermissionError(err) {
				return fmt.Errorf("failed to move file %s: %w (the file is locked or cannot be replaced, is it still in use?)", artifact.Filename, err)
			}
			return fmt.Errorf("failed to move file %s: %w", artifact.Filename, err)
		}
		log.Debugf("updates/%s: %s moved", u.cfg.Name, artifact.Filename)
	}

	// Set new index on module.
	u.index = downloader.index
	log.Infof("updates/%s: update complete (v%s from %s)", u.cfg.Name, u.index.Version, u.index.Published)

	return nil
}

// moveFile moves a file and falls back to copying if it fails.
func (u *Updater) moveFile(currentPath, newPath string, sha256sum string, filePermission utils.FSPermission) error {
	// Try to simply move file.
	err := os.Rename(currentPath, newPath)
	if err == nil {
		// Moving was successful, return.
		_ = applyFilePermission(newPath, filePermission)
		return nil
	}
	log.Tracef("updates/%s: failed to move to %q, falling back to copy+delete: %s", u.cfg.Name, newPath, err)

	// Copy and check the checksum while we are at it.
	err = copyAndCheckSHA256Sum(currentPath, newPath, sha256sum, filePermission)
	if err != nil {
		return fmt.Errorf("move failed, copy+delete fallback failed: %w", err)
	}

	return nil
}

// recoverFromFailedUpgrade attempts to roll back any moved files by the upgrade process.
func (u *Updater) recoverFromFailedUpgrade() error {
	// Get list of files from purge dir.
	files, err := os.ReadDir(u.cfg.PurgeDirectory)
	if err != nil {
		return err
	}

	// Move all files back to main dir.
	for _, file := range files {
		purgedFile := filepath.Join(u.cfg.PurgeDirectory, file.Name())
		activeFile := filepath.Join(u.cfg.Directory, file.Name())
		err := u.moveFile(purgedFile, activeFile, "", utils.PublicReadPermission)
		if err != nil {
			// Only warn and continue to recover as many files as possible.
			log.Warningf("updates/%s: failed to roll back file %s: %s", u.cfg.Name, file.Name(), err)
		}
	}

	return nil
}

func (u *Updater) cleanupAfterUpgrade() error {
	var errs []error

	// Leftovers that cannot be removed are logged by removeDirectoryTree; they
	// must not fail an otherwise successful upgrade.
	if err := u.removeDirectoryTree(u.cfg.PurgeDirectory); err != nil {
		errs = append(errs, fmt.Errorf("delete purge dir: %w", err))
	}

	if err := u.removeDirectoryTree(u.cfg.DownloadDirectory); err != nil {
		errs = append(errs, fmt.Errorf("delete download dir: %w", err))
	}

	return errors.Join(errs...)
}

func (u *Updater) deleteUnfinishedFiles(dir string) error {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return err
	}

	for _, e := range entries {
		switch {
		case e.IsDir():
			// Continue.

		case strings.HasSuffix(e.Name(), ".download"):
			path := filepath.Join(dir, e.Name())
			log.Warningf("updates/%s: deleting unfinished download file: %s", u.cfg.Name, path)
			err := os.Remove(path)
			if err != nil {
				log.Errorf("updates/%s: failed to delete unfinished download file %s: %s", u.cfg.Name, path, err)
			}

		case strings.HasSuffix(e.Name(), ".copy"):
			path := filepath.Join(dir, e.Name())
			log.Warningf("updates/%s: deleting unfinished copied file: %s", u.cfg.Name, path)
			err := os.Remove(path)
			if err != nil {
				log.Errorf("updates/%s: failed to delete unfinished copied file %s: %s", u.cfg.Name, path, err)
			}
		}
	}

	return nil
}

func (u *Updater) applyPostUpgradeCommands() error {
	// At this point, we assume that the upgrade was successful and all files are in place.
	// We need to execute the post-upgrade commands, if any.

	if len(u.cfg.PostUpgradeCommands) == 0 {
		return nil
	}

	// collect full paths to files that were upgraded, required to check the trigger.
	upgradedFiles := make(map[string]struct{})
	for _, artifact := range u.index.Artifacts {
		upgradedFiles[filepath.Join(u.cfg.Directory, artifact.Filename)] = struct{}{}
	}

	// Execute post-upgrade commands.
	for _, puCmd := range u.cfg.PostUpgradeCommands {

		// Check trigger to ensure that we need to run this command.
		if len(puCmd.TriggerArtifactFName) > 0 {
			if _, ok := upgradedFiles[puCmd.TriggerArtifactFName]; !ok {
				continue
			}
		}

		log.Debugf("updates/%s: executing post-upgrade command: '%s %s'", u.cfg.Name, puCmd.Command, strings.Join(puCmd.Args, " "))
		output, err := exec.Command(puCmd.Command, puCmd.Args...).CombinedOutput()
		if err != nil {
			if puCmd.FailOnError {
				return fmt.Errorf("post-upgrade command '%s %s' failed: %w, output: %s", puCmd.Command, strings.Join(puCmd.Args, " "), err, string(output))
			}

			log.Warningf("updates/%s: post-upgrade command '%s %s' failed, but ignored. Error: %s", u.cfg.Name, puCmd.Command, strings.Join(puCmd.Args, " "), err)
		}
	}

	return nil
}

// The upgrade process modifies the files and directories it manages: it moves
// them to the purge directory, installs new versions and removes leftovers. Some
// of these operations can fail for reasons that are not defects of the upgrade
// itself - a file may be locked by another process (a still running binary, a
// virus scanner) or we may not be allowed to modify it. Such conditions must not
// fail the whole upgrade: they only mean that a rollback copy or a cleanup step
// has to be skipped or retried later.
//
// The helpers below implement that policy. They classify errors and degrade
// gracefully where the safety net is optional, while still reporting real errors.

// Windows error codes used by isLockedOrPermissionError. They are spelled out
// here because the syscall package only exports them on windows builds, while
// this package is built for all platforms.
const (
	windowsErrorAccessDenied     = 5
	windowsErrorSharingViolation = 32
	windowsErrorLockViolation    = 33
	windowsErrorUserMappedFile   = 1224
)

// isLockedOrPermissionError reports whether err was caused by a locked file or by
// missing permissions, i.e. by a condition that may resolve on its own and that
// justifies skipping the failed operation instead of failing the upgrade.
func isLockedOrPermissionError(err error) bool {
	if err == nil {
		return false
	}

	// Covers ERROR_ACCESS_DENIED on Windows and EACCES/EPERM on unix.
	if errors.Is(err, fs.ErrPermission) {
		return true
	}

	if runtime.GOOS == "windows" {
		var errno syscall.Errno
		if errors.As(err, &errno) {
			switch uintptr(errno) {
			case windowsErrorAccessDenied,
				windowsErrorSharingViolation,
				windowsErrorLockViolation,
				windowsErrorUserMappedFile:
				return true
			}
		}
	}

	return false
}

// The permission policy of the updater lives in exactly one place: utils.
//
// utils.SetFilePermission applies a permission tier, probes whether the calling
// process can still work with the object afterwards, and rolls the tier back when
// it took the access away. An unprivileged process cannot enforce a tier anyway -
// the tier only grants SYSTEM and the Administrators group - so rolling it back is
// the right answer for the updater: it has to write into, and delete from, the
// directories and files it manages (see base/utils/permissions_windows.go).
//
// The updater used to duplicate that decision here: it applied the tier to a
// throwaway file first and asked whether it could still write to it. Since
// utils.SetFilePermission rolls its own tier back, that probe could only ever
// answer "the access is kept", so the branch that skipped the tier was dead code
// that cost one temporary directory and one extra write per probed tier. Both
// helpers below are therefore thin wrappers that decide nothing themselves.

// ensureDirectory ensures that path is a directory with the given permission tier.
//
// The updater has to write into - and delete from - the directories it manages, so
// it must never lock itself out of them; utils.EnsureDirectory and
// utils.SetFilePermission guarantee that (see above). A file in the way is replaced
// by the directory.
func ensureDirectory(path string, perm utils.FSPermission) error {
	return utils.EnsureDirectory(path, perm)
}

// applyFilePermission applies the given permission tier to path.
//
// Whether the tier is kept is decided by utils.SetFilePermission, which rolls it
// back when it would take the access of the updater to the object away (see above).
func applyFilePermission(path string, perm utils.FSPermission) error {
	return utils.SetFilePermission(path, perm)
}

// removeDirectoryTree removes dir including all of its content in a best effort
// manner.
//
// Entries that are locked or that we are not allowed to delete are logged and
// skipped: a leftover file must not fail the upgrade, it is simply retried
// during a later run. Only real errors - like I/O errors - are returned.
func (u *Updater) removeDirectoryTree(dir string) error {
	entries, err := os.ReadDir(dir)
	if err != nil {
		if errors.Is(err, fs.ErrNotExist) {
			return nil
		}
		return fmt.Errorf("read directory %s: %w", dir, err)
	}

	var realErrors []error
	for _, entry := range entries {
		path := filepath.Join(dir, entry.Name())
		if entry.IsDir() {
			if err := u.removeDirectoryTree(path); err != nil {
				realErrors = append(realErrors, err)
			}
			continue
		}

		err := os.Remove(path)
		switch {
		case err == nil, errors.Is(err, fs.ErrNotExist):
			// Removed (or already gone).
		case isLockedOrPermissionError(err):
			log.Warningf("updates/%s: keeping %s, it is locked or may not be deleted by us (will retry on the next update): %s", u.cfg.Name, path, err)
		default:
			realErrors = append(realErrors, fmt.Errorf("delete file %s: %w", path, err))
		}
	}

	// Remove the directory itself, if it is empty by now.
	err = os.Remove(dir)
	switch {
	case err == nil, errors.Is(err, fs.ErrNotExist):
		// Removed (or already gone).
	case isLockedOrPermissionError(err):
		log.Warningf("updates/%s: keeping directory %s, it is locked or may not be deleted by us (will retry on the next update): %s", u.cfg.Name, dir, err)
	case errors.Is(err, fs.ErrExist):
		// Not empty: it still contains entries that we could not delete, which
		// were already logged above.
		log.Debugf("updates/%s: keeping directory %s, it still contains entries that cannot be removed", u.cfg.Name, dir)
	default:
		realErrors = append(realErrors, fmt.Errorf("remove directory %s: %w", dir, err))
	}

	return errors.Join(realErrors...)
}
