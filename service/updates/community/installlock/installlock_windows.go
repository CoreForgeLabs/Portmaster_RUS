//go:build windows

package installlock

import (
	"errors"
	"os"

	"golang.org/x/sys/windows"
)

// lockFileHandle takes an exclusive lock on the first byte of file.
//
// LockFileEx with LOCKFILE_FAIL_IMMEDIATELY never waits: a lock that is already
// held - by another handle of this process or by another process - comes back as
// ERROR_LOCK_VIOLATION at once, which Acquire reports as ErrBusy.
//
// The handle must stay open for as long as the installation runs: closing it, or
// the death of the process, drops the lock, which is exactly what makes a
// crash-safe guard out of it.
func lockFileHandle(file *os.File) error {
	err := windows.LockFileEx(
		windows.Handle(file.Fd()), //nolint:gosec // the handle of an open file
		windows.LOCKFILE_EXCLUSIVE_LOCK|windows.LOCKFILE_FAIL_IMMEDIATELY,
		0, 1, 0,
		new(windows.Overlapped),
	)
	switch {
	case err == nil:
		return nil
	case errors.Is(err, windows.ERROR_LOCK_VIOLATION), errors.Is(err, windows.ERROR_LOCK_FAILED):
		return ErrBusy
	default:
		return err
	}
}

// unlockFileHandle releases the lock taken by lockFileHandle.
//
// A failure here is not fatal: Close on the handle drops the lock as well.
func unlockFileHandle(file *os.File) error {
	return windows.UnlockFileEx(
		windows.Handle(file.Fd()), //nolint:gosec // the handle of an open file
		0, 1, 0,
		new(windows.Overlapped),
	)
}
