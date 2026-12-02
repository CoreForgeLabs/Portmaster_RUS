package community

// Cross-process half of the installation guard.
//
// The sync.Mutex in install.go only serializes the Install calls of one process.
// The core can run more than once at the same time - the Windows service
// (PortmasterCore) and a manually started portmaster-core.exe, say - and both
// would stage into the same binary directory, verify the bytes the other one is
// writing and swap the same targets through the same ".ru-old" path. The result
// is a mixed pair of portmaster.zip and portmaster-core.exe, sometimes a missing
// file, and the call that reported success is not the one whose files are in
// place.
//
// The guard here is an OS file lock instead of a flag in memory: the process
// takes it exclusively and every other process is refused immediately (no
// queueing: the caller gets ErrInstallInProgress and the API answers 409). The
// kernel owns the lock, so it disappears with the process that holds it - a
// crash cannot block installations forever, and a lock file that is left behind
// is harmless, because the file itself is not the lock. The platform part lives
// in the installlock subpackage.
//
// The lock file lives in the data directory of the core
// (C:\ProgramData\Portmaster), not in the binary directory: the binary
// directory is exactly what an installation replaces, it may be read-only for a
// core that runs without elevation, and a foreign file next to the installed
// binaries would only confuse the uninstaller and the user.

import (
	"errors"
	"fmt"
	"path/filepath"

	"github.com/safing/portmaster/service/updates/community/installlock"
)

// installLockFileName is the name of the lock file in the data directory.
const installLockFileName = "install.lock"

// installFileLock is the installation's view of the OS lock: it translates the
// "held by somebody else" answer of the lock package into ErrInstallInProgress,
// which is what the API reports as 409.
type installFileLock struct {
	lock installlock.FileLock
}

// acquire takes the exclusive OS lock on path, creating the directory and the
// lock file if they do not exist yet.
//
// It fails with ErrInstallInProgress when another process - or another
// installFileLock of this one - holds it; every other failure is reported as is.
func (l *installFileLock) acquire(path string) error {
	err := l.lock.Acquire(path)
	if err == nil {
		return nil
	}
	if errors.Is(err, installlock.ErrBusy) {
		return fmt.Errorf("%w: %q is locked by another process", ErrInstallInProgress, path)
	}

	return err
}

// release drops the lock. Calling it more than once is safe.
func (l *installFileLock) release() {
	l.lock.Release()
}

// heldPath returns the path this value currently locks, or an empty string.
func (l *installFileLock) heldPath() string {
	return l.lock.HeldPath()
}

// installLockPath returns the path of the installation lock for cfg.
//
// The lock belongs to the data directory of the core (C:\ProgramData\Portmaster),
// which Config carries as DataDir. When a caller leaves DataDir empty, it is
// derived from the paths the core fills from it: the directory of CacheFile
// first, then the one of BackupDir, then BackupDir itself - the backup directory
// is never a target of an installation, so it stays usable even when it points
// into BinDir.
//
// A candidate that resolves to the binary directory is skipped: that directory
// is what an installation replaces, a core without elevation may not be able to
// write to it, and a lock file next to the installed binaries would be taken
// for part of the installation. Configurations that point the backup directory
// into the binary directory (as the package tests do) therefore fall back to the
// backup directory itself, which is never a target of an installation.
func installLockPath(cfg Config) (string, error) {
	for _, candidate := range []string{
		cfg.DataDir,
		filepath.Dir(cfg.CacheFile),
		filepath.Dir(cfg.BackupDir),
		cfg.BackupDir,
	} {
		if !usableLockDir(candidate, cfg.BinDir) {
			continue
		}
		return filepath.Join(candidate, installLockFileName), nil
	}

	return "", errors.New("community updates: no data directory configured for the installation lock")
}

// usableLockDir reports whether dir is a directory the lock may be placed in.
func usableLockDir(dir, binDir string) bool {
	if dir == "" || dir == "." {
		return false
	}
	if binDir == "" {
		return true
	}
	return !sameDir(dir, binDir)
}

// sameDir compares two paths after cleaning them.
func sameDir(a, b string) bool {
	return filepath.Clean(a) == filepath.Clean(b)
}
