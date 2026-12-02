// Package installlock implements the cross-process guard of the community
// update installation: an exclusive OS lock on a file in the data directory of
// the core.
//
// It lives in its own package because the community update channel itself must
// stay free of OS specific calls (see TestHardeningPackageHasNoSystemWideCalls
// in the parent package): the lock is the only part of that channel that needs
// the operating system, and keeping it here makes the boundary visible instead
// of hiding an import of syscall or golang.org/x/sys between the update logic.
package installlock

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sync"

	"github.com/safing/portmaster/base/log"
)

// ErrBusy is returned by Acquire when the lock is held by another process - or
// by another handle of this one. The caller is expected to translate it into its
// own "already running" error.
var ErrBusy = errors.New("install lock is held by another process")

// FileLock is one held or free OS file lock.
//
// It is deliberately not reentrant: a second Acquire while the value holds the
// lock is an installation in progress and is refused, exactly like a second
// process would be.
type FileLock struct {
	mu   sync.Mutex
	file *os.File
	path string
}

// Acquire takes the exclusive OS lock on path and keeps the handle open until
// Release.
//
// The directory of the lock file is created when it does not exist yet: on a
// fresh installation the data directory may be missing, and that must not be
// what fails an update.
//
// Acquire returns ErrBusy when the lock is held - by another process or by this
// value. Every other failure is reported as is. A failed Acquire never leaves
// the file handle open.
func (l *FileLock) Acquire(path string) error {
	l.mu.Lock()
	defer l.mu.Unlock()

	if l.file != nil {
		return fmt.Errorf("%w: this process already holds the installation lock %q", ErrBusy, l.path)
	}
	if path == "" {
		return errors.New("install lock: no path given")
	}

	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return fmt.Errorf("install lock: failed to create the directory of %q: %w", path, err)
	}

	file, err := os.OpenFile(path, os.O_CREATE|os.O_RDWR, 0o644) //nolint:gosec // it is a lock file, not a secret
	if err != nil {
		return fmt.Errorf("install lock: failed to open %q: %w", path, err)
	}

	if err := lockFileHandle(file); err != nil {
		// Close the handle on every failure: an open handle without the lock is
		// useless and would keep the file busy on Windows.
		_ = file.Close()

		if errors.Is(err, ErrBusy) {
			return fmt.Errorf("%w: %q", ErrBusy, path)
		}
		return fmt.Errorf("install lock: failed to lock %q: %w", path, err)
	}

	l.file = file
	l.path = path
	return nil
}

// Release drops the lock.
//
// It is safe to call it more than once and on a lock that was never acquired:
// the installation defers it unconditionally, and so does the panic path of a
// critical section.
func (l *FileLock) Release() {
	l.mu.Lock()
	defer l.mu.Unlock()

	if l.file == nil {
		return
	}

	// Closing the handle below releases the lock as well, so a failing unlock is
	// not something the installation has to act on - it is worth a log line at
	// most.
	if err := unlockFileHandle(l.file); err != nil {
		log.Debugf("community updates: failed to unlock the installation lock %s: %s", l.path, err)
	}
	if err := l.file.Close(); err != nil {
		log.Debugf("community updates: failed to close the installation lock %s: %s", l.path, err)
	}

	l.file = nil
	l.path = ""
}

// HeldPath returns the path this value currently locks, or an empty string.
func (l *FileLock) HeldPath() string {
	l.mu.Lock()
	defer l.mu.Unlock()

	return l.path
}
