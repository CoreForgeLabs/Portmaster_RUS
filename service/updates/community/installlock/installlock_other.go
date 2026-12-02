//go:build !windows

package installlock

import (
	"errors"
	"os"
	"syscall"
)

// lockFileHandle takes an exclusive advisory lock on file.
//
// LOCK_NB makes flock return instead of waiting: EWOULDBLOCK means that another
// process - or another open file description of this one - holds the lock, which
// Acquire reports as ErrBusy.
//
// The handle must stay open for as long as the installation runs: closing it, or
// the death of the process, drops the lock, which is exactly what makes a
// crash-safe guard out of it.
func lockFileHandle(file *os.File) error {
	err := syscall.Flock(int(file.Fd()), syscall.LOCK_EX|syscall.LOCK_NB)
	switch {
	case err == nil:
		return nil
	case errors.Is(err, syscall.EWOULDBLOCK), errors.Is(err, syscall.EAGAIN):
		return ErrBusy
	default:
		return err
	}
}

// unlockFileHandle releases the lock taken by lockFileHandle.
//
// A failure here is not fatal: Close on the handle drops the lock as well.
func unlockFileHandle(file *os.File) error {
	return syscall.Flock(int(file.Fd()), syscall.LOCK_UN)
}
