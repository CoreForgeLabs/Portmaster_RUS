package community

// Tests of the cross-process half of the installation guard: the OS file lock
// that keeps a second portmaster-core out of an installation.
//
// The lock primitive itself (refusal of a second handle, release on panic and on
// the death of the process) is tested in the installlock subpackage; everything
// here is about the installation's use of it: the lock has to live in the data
// directory instead of the binary or working directory, a missing data directory
// must not fail an installation, and a held lock must reach the caller as
// ErrInstallInProgress - which is the 409 of the API.

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

// --- helpers ---

// lockTestPath returns a path for a lock file in a fresh temporary directory.
func lockTestPath(t *testing.T) string {
	t.Helper()

	return filepath.Join(t.TempDir(), installLockFileName)
}

// assertLockIsFree fails if the lock file at path is still locked.
func assertLockIsFree(t *testing.T, path string) {
	t.Helper()

	lock := &installFileLock{}
	if err := lock.acquire(path); err != nil {
		t.Fatalf("the installation lock %q is not free: %s", path, err)
	}
	lock.release()
}

// --- the lock as the installation uses it ---

// TestInstallLockRefusesSecondAcquire pins the answer a caller depends on: a
// second acquisition of the same lock fails with ErrInstallInProgress instead of
// waiting, which is what turns into HTTP 409.
func TestInstallLockRefusesSecondAcquire(t *testing.T) {
	path := lockTestPath(t)

	first := &installFileLock{}
	if err := first.acquire(path); err != nil {
		t.Fatalf("first acquire failed: %s", err)
	}
	defer first.release()

	second := &installFileLock{}
	if err := second.acquire(path); !errors.Is(err, ErrInstallInProgress) {
		t.Fatalf("second acquire = %v, want ErrInstallInProgress", err)
	}
	if held := second.heldPath(); held != "" {
		t.Errorf("a refused acquire holds %q", held)
	}

	first.release()
	if err := first.acquire(path); err != nil {
		t.Fatalf("acquire after release failed: %s", err)
	}
}

// TestInstallLockRefusesAnotherHandleOnTheSameFile proves that the refusal comes
// from the OS and not from the "already held" field of one value: a second handle
// on the very same file is refused while the first one holds the OS lock, and the
// answer is ErrInstallInProgress.
func TestInstallLockRefusesAnotherHandleOnTheSameFile(t *testing.T) {
	path := lockTestPath(t)

	holder := &installFileLock{}
	if err := holder.acquire(path); err != nil {
		t.Fatalf("acquire failed: %s", err)
	}

	other := &installFileLock{}
	if err := other.acquire(path); !errors.Is(err, ErrInstallInProgress) {
		t.Fatalf("acquire of a locked file through a second handle = %v, want ErrInstallInProgress", err)
	}
	if held := other.heldPath(); held != "" {
		t.Errorf("the refused acquire holds %q", held)
	}

	holder.release()
	assertLockIsFree(t, path)

	// The refused acquire must have closed its handle: on Windows a handle left
	// open would keep the file from being removed even after the lock is gone.
	if err := os.Remove(path); err != nil {
		t.Fatalf("the refused acquire left the lock file busy: %s", err)
	}
}

// TestInstallLockReleaseIsIdempotent covers the deferred release of Install: the
// value may be released more than once and even when it never took the lock (an
// acquire that failed, a critical section that panicked before it).
func TestInstallLockReleaseIsIdempotent(t *testing.T) {
	path := lockTestPath(t)

	never := &installFileLock{}
	never.release()
	never.release()

	lock := &installFileLock{}
	if err := lock.acquire(path); err != nil {
		t.Fatalf("acquire failed: %s", err)
	}
	lock.release()
	lock.release()

	assertLockIsFree(t, path)
}

// TestInstallLockCreatesMissingDataDir covers a fresh installation, where the data
// directory does not exist yet: the lock has to create it instead of failing the
// installation.
func TestInstallLockCreatesMissingDataDir(t *testing.T) {
	dataDir := filepath.Join(t.TempDir(), "Portmaster", "nested")
	path := filepath.Join(dataDir, installLockFileName)

	if _, err := os.Stat(dataDir); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("the test directory exists already: %v", err)
	}

	// The working directory must never be used for the lock, so a file that
	// appears there is a failure.
	cwd, err := os.Getwd()
	if err != nil {
		t.Fatalf("failed to get the working directory: %s", err)
	}
	cwdLock := filepath.Join(cwd, installLockFileName)
	_, cwdErrBefore := os.Stat(cwdLock)

	lock := &installFileLock{}
	if err := lock.acquire(path); err != nil {
		t.Fatalf("acquire in a missing data directory failed: %s", err)
	}
	defer lock.release()

	info, err := os.Stat(path)
	if err != nil {
		t.Fatalf("no lock file in the data directory: %s", err)
	}
	if info.IsDir() {
		t.Fatalf("%q is a directory, not a lock file", path)
	}

	if _, cwdErrAfter := os.Stat(cwdLock); (cwdErrBefore == nil) != (cwdErrAfter == nil) {
		t.Errorf("the installation lock was created in the working directory %s", cwd)
	}
}

// TestInstallLockPathUsesDataDir pins where the lock file goes. The data
// directory is not a field of Config, it is derived from the two paths the core
// fills from it; a path in the binary directory would be part of what an
// installation replaces and is refused.
func TestInstallLockPathUsesDataDir(t *testing.T) {
	base := t.TempDir()
	binDir := filepath.Join(base, "bin")
	dataDir := filepath.Join(base, "data")
	wantLock := filepath.Join(dataDir, installLockFileName)

	// The configuration the core builds in core/update_config.go.
	coreConfig := Config{
		BinDir:    binDir,
		BackupDir: filepath.Join(dataDir, DefaultBackupDirName),
		CacheFile: filepath.Join(dataDir, "ru-update-cache.json"),
	}
	path, err := installLockPath(coreConfig)
	if err != nil {
		t.Fatalf("no lock path for the core configuration: %s", err)
	}
	if path != wantLock {
		t.Errorf("lock path = %q, want %q", path, wantLock)
	}

	// Without the release cache the parent of the backup directory is used.
	noCache := coreConfig
	noCache.CacheFile = ""
	path, err = installLockPath(noCache)
	if err != nil {
		t.Fatalf("no lock path without a cache file: %s", err)
	}
	if path != wantLock {
		t.Errorf("lock path without a cache file = %q, want %q", path, wantLock)
	}

	// A backup directory inside the binary directory (the layout of the tests)
	// must not put the lock next to the installed binaries.
	insideBin := Config{
		BinDir:    binDir,
		BackupDir: filepath.Join(binDir, "backup"),
	}
	path, err = installLockPath(insideBin)
	if err != nil {
		t.Fatalf("no lock path for a backup directory inside the binary directory: %s", err)
	}
	if filepath.Dir(path) == filepath.Clean(binDir) {
		t.Errorf("the lock file %q is placed in the binary directory", path)
	}

	// Nothing to derive a data directory from: report it instead of guessing.
	if _, err := installLockPath(Config{BinDir: binDir}); err == nil {
		t.Error("a configuration without a data directory was accepted")
	}
}
