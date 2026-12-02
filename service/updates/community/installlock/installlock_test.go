package installlock

// Tests of the OS lock itself: that a second holder is refused, that the lock is
// gone when the process that held it dies, that a failed acquisition leaks
// nothing, and that releasing twice is as harmless as never releasing.

import (
	"bufio"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

const testLockFileName = "install.lock"

// --- helpers ---

// lockTestPath returns a path for a lock file in a fresh temporary directory.
func lockTestPath(t *testing.T) string {
	t.Helper()

	return filepath.Join(t.TempDir(), testLockFileName)
}

// assertLockIsFree fails if the lock file at path is still locked.
func assertLockIsFree(t *testing.T, path string) {
	t.Helper()

	lock := &FileLock{}
	if err := lock.Acquire(path); err != nil {
		t.Fatalf("the installation lock %q is not free: %s", path, err)
	}
	lock.Release()
}

// --- the lock itself ---

// TestAcquireRefusesSecondAcquire pins the basic promise: while this value holds
// the lock, a second acquisition of the same file fails with ErrBusy instead of
// waiting.
func TestAcquireRefusesSecondAcquire(t *testing.T) {
	path := lockTestPath(t)

	first := &FileLock{}
	if err := first.Acquire(path); err != nil {
		t.Fatalf("first acquire failed: %s", err)
	}
	defer first.Release()

	second := &FileLock{}
	if err := second.Acquire(path); !errors.Is(err, ErrBusy) {
		t.Fatalf("second acquire = %v, want ErrBusy", err)
	}
	if held := second.HeldPath(); held != "" {
		t.Errorf("a refused acquire holds %q", held)
	}

	first.Release()
	if err := first.Acquire(path); err != nil {
		t.Fatalf("acquire after release failed: %s", err)
	}
	first.Release()
}

// TestAcquireRefusesAnotherHandleOnTheSameFile proves that the refusal comes from
// the OS and not from the "already held" field of one value: a second handle on
// the very same file is refused while the first one holds the OS lock.
func TestAcquireRefusesAnotherHandleOnTheSameFile(t *testing.T) {
	path := lockTestPath(t)

	holder := &FileLock{}
	if err := holder.Acquire(path); err != nil {
		t.Fatalf("acquire failed: %s", err)
	}

	// A fresh value has no idea that the file is taken; only the OS knows.
	other := &FileLock{}
	if err := other.Acquire(path); !errors.Is(err, ErrBusy) {
		t.Fatalf("acquire of a locked file through a second handle = %v, want ErrBusy", err)
	}

	holder.Release()
	assertLockIsFree(t, path)

	// The refused acquire must have closed its handle: on Windows a handle left
	// open would keep the file from being removed even after the lock is gone.
	if err := os.Remove(path); err != nil {
		t.Fatalf("the refused acquire left the lock file busy: %s", err)
	}
}

// TestReleaseIsIdempotent covers the deferred release of the installation: the
// value may be released more than once and even when it never took the lock (an
// acquire that failed, a critical section that panicked before it).
func TestReleaseIsIdempotent(t *testing.T) {
	path := lockTestPath(t)

	never := &FileLock{}
	never.Release()
	never.Release()

	lock := &FileLock{}
	if err := lock.Acquire(path); err != nil {
		t.Fatalf("acquire failed: %s", err)
	}
	lock.Release()
	lock.Release()

	assertLockIsFree(t, path)
}

// TestPanicReleasesLock proves that a panic inside the critical section does not
// leave the lock behind: a deferred release runs while the panic unwinds, which
// is how an installation survives a panic in the swap or the rollback.
func TestPanicReleasesLock(t *testing.T) {
	path := lockTestPath(t)

	func() {
		defer func() {
			if recovered := recover(); recovered == nil {
				t.Fatal("the test did not panic")
			}
		}()

		lock := &FileLock{}
		if err := lock.Acquire(path); err != nil {
			t.Fatalf("acquire failed: %s", err)
		}
		defer lock.Release()

		panic("failure inside the critical section")
	}()

	assertLockIsFree(t, path)
}

// TestAcquireCreatesMissingDirectory covers a fresh installation, where the data
// directory does not exist yet: the lock has to create it instead of failing the
// installation.
func TestAcquireCreatesMissingDirectory(t *testing.T) {
	dataDir := filepath.Join(t.TempDir(), "Portmaster", "nested")
	path := filepath.Join(dataDir, testLockFileName)

	if _, err := os.Stat(dataDir); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("the test directory exists already: %v", err)
	}

	lock := &FileLock{}
	if err := lock.Acquire(path); err != nil {
		t.Fatalf("acquire in a missing directory failed: %s", err)
	}
	defer lock.Release()

	info, err := os.Stat(path)
	if err != nil {
		t.Fatalf("no lock file in the created directory: %s", err)
	}
	if info.IsDir() {
		t.Fatalf("%q is a directory, not a lock file", path)
	}
}

// TestAcquireRejectsEmptyPath pins that a configuration without a lock location
// is an error instead of a lock in the working directory.
func TestAcquireRejectsEmptyPath(t *testing.T) {
	lock := &FileLock{}
	if err := lock.Acquire(""); err == nil {
		lock.Release()
		t.Fatal("acquire of an empty path succeeded")
	}
}

// --- the lock and the life of a process ---

// Environment of the helper process that holds the lock until it is killed.
const (
	lockHolderEnv     = "PORTMASTER_TEST_INSTALL_LOCK_HOLDER"
	lockHolderPathEnv = "PORTMASTER_TEST_INSTALL_LOCK_PATH"
)

// TestLockDiesWithTheProcess proves the property the whole guard is built on: the
// lock is not a file that has to be cleaned up, it is a kernel object that
// disappears with the process holding it. A crashed installation therefore
// cannot block the next one forever.
func TestLockDiesWithTheProcess(t *testing.T) {
	if os.Getenv(lockHolderEnv) == "1" {
		// Helper mode: run by the test below and killed while holding the lock.
		lock := &FileLock{}
		if err := lock.Acquire(os.Getenv(lockHolderPathEnv)); err != nil {
			fmt.Fprintf(os.Stderr, "helper: acquire failed: %s\n", err)
			os.Exit(2)
		}
		fmt.Println("locked")
		time.Sleep(time.Minute) // the parent kills us long before this
		os.Exit(3)
	}

	path := lockTestPath(t)

	cmd := exec.Command(os.Args[0], "-test.run=^TestLockDiesWithTheProcess$", "-test.timeout=120s") //nolint:gosec // the test binary itself
	cmd.Env = append(os.Environ(), lockHolderEnv+"=1", lockHolderPathEnv+"="+path)
	cmd.Stderr = os.Stderr

	stdout, err := cmd.StdoutPipe()
	if err != nil {
		t.Fatalf("failed to open the output of the helper process: %s", err)
	}
	if err := cmd.Start(); err != nil {
		t.Fatalf("failed to start the helper process: %s", err)
	}
	// Nothing may leave this test with a running helper.
	defer func() {
		_ = cmd.Process.Kill()
		_ = cmd.Wait()
	}()

	locked := make(chan struct{})
	readDone := make(chan error, 1)
	go func() {
		scanner := bufio.NewScanner(stdout)
		for scanner.Scan() {
			if strings.Contains(scanner.Text(), "locked") {
				close(locked)
				return
			}
		}
		readDone <- scanner.Err()
	}()

	select {
	case <-locked:
	case err := <-readDone:
		t.Fatalf("the helper process did not take the lock: %v", err)
	case <-time.After(60 * time.Second):
		t.Fatal("timed out waiting for the helper process to take the lock")
	}

	// As long as the process lives, the lock is held.
	refused := &FileLock{}
	if err := refused.Acquire(path); !errors.Is(err, ErrBusy) {
		t.Fatalf("acquire while another process holds the lock = %v, want ErrBusy", err)
	}

	// Kill it without any cleanup, like a crashed core.
	if err := cmd.Process.Kill(); err != nil {
		t.Fatalf("failed to kill the helper process: %s", err)
	}
	_ = cmd.Wait()

	// The kernel released the lock with the process. Poll briefly: the handles of
	// a dying process may take a moment to be closed.
	deadline := time.Now().Add(30 * time.Second)
	for {
		lock := &FileLock{}
		err := lock.Acquire(path)
		if err == nil {
			lock.Release()
			return
		}
		if !errors.Is(err, ErrBusy) {
			t.Fatalf("acquire after the death of the holder failed: %s", err)
		}
		if time.Now().After(deadline) {
			t.Fatal("the installation lock survived the process that held it")
		}
		time.Sleep(50 * time.Millisecond)
	}
}
