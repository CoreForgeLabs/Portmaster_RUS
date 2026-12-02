//go:build windows

package utils

import (
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"os"
	"runtime"
	"sync"

	"github.com/hectane/go-acl"
	"golang.org/x/sys/windows"
)

var (
	systemSID *windows.SID
	adminsSID *windows.SID
	usersSID  *windows.SID
)

func init() {
	// Initialize Security ID for all need groups.
	// Reference: https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/manage/understand-security-identifiers
	var err error
	systemSID, err = windows.StringToSid("S-1-5-18") // SYSTEM (Local System)
	if err != nil {
		panic(err)
	}
	adminsSID, err = windows.StringToSid("S-1-5-32-544") // Administrators
	if err != nil {
		panic(err)
	}
	usersSID, err = windows.StringToSid("S-1-5-32-545") // Users
	if err != nil {
		panic(err)
	}
}

// SetFilePermission sets the permission of a file or directory.
//
// A permission tier is enforced by replacing the whole DACL of the object with a
// protected (non inheriting) one. Only SYSTEM, the Administrators and - depending
// on the tier - the Users group are granted access.
//
// A process that is not running with elevated rights is in none of the groups that
// are granted write access. Such a process loses the write and delete access to
// the very object it has just written, and it cannot undo that: the owner of an
// object can always take the right to change its DACL back, so the replacement
// does not protect the object from the process, it only breaks the process. This
// was the case for the updater on user directory installations, where the first
// update left the updater unable to write to or delete its own files.
//
// Therefore a tier is only kept when the calling process does not lose access that
// it had before. Otherwise the previous DACL is restored and a warning is logged
// once per path. An elevated process (a service running as SYSTEM or as an
// administrator) keeps its access and therefore gets the tier applied exactly as
// before.
//
// An object that had no DACL at all - a NULL DACL, which grants everyone full
// access - is restored to exactly that NULL DACL. The tier is not enforced on such
// an object either, and the same warning is logged: the object stays reachable for
// the calling process instead of locking it out of its own file.
func SetFilePermission(path string, perm FSPermission) error {
	if !permissionTierIsKnown(perm) {
		// Unknown tier: keep the historic behaviour of doing nothing.
		return nil
	}

	// Remember the current DACL, so that it can be put back when the tier takes the
	// access of the current process away.
	previousSD, snapshotErr := windows.GetNamedSecurityInfo(
		path,
		windows.SE_FILE_OBJECT,
		windows.DACL_SECURITY_INFORMATION,
	)

	// Probe the access before the tier is applied. If the current process cannot
	// use the object already, the tier cannot take anything away from it, and the
	// historic behaviour of enforcing the tier is kept.
	accessBefore := probePermissionCallerAccess(path)

	if err := applyPermissionTier(path, perm); err != nil {
		return err
	}

	// Only a process that had access to lose can lose it.
	if accessBefore != callerAccessGranted {
		return nil
	}
	if probePermissionCallerAccess(path) != callerAccessDenied {
		return nil
	}

	// Applying the tier took the access of the current process away. Restore the
	// previous permissions and report that the tier was skipped instead of leaving
	// the caller locked out of its own object.
	switch {
	case snapshotErr != nil:
		return fmt.Errorf(
			"utils: permission tier %d removed the access of the current process to %s, and the previous permissions could not be read for a restore: %w",
			perm, path, snapshotErr,
		)
	case previousSD == nil:
		return fmt.Errorf(
			"utils: permission tier %d removed the access of the current process to %s, and the object has no previous permissions to restore",
			perm, path,
		)
	}
	if err := restorePreviousPermissions(path, previousSD); err != nil {
		return fmt.Errorf(
			"utils: permission tier %d removed the access of the current process to %s: %w",
			perm, path, err,
		)
	}
	logSkippedPermissionTier(path, perm)

	return nil
}

// permissionTierIsKnown reports whether the given permission tier is implemented
// on windows.
func permissionTierIsKnown(perm FSPermission) bool {
	switch perm {
	case AdminOnlyPermission, AdminOnlyExecPermission,
		PublicReadPermission, PublicReadExecPermission,
		PublicWritePermission, PublicWriteExecPermission:
		return true
	}
	return false
}

// applyPermissionTier replaces the whole DACL of path with the one of the given
// permission tier. Inheritance is turned off, so the object keeps exactly the
// entries of the tier.
func applyPermissionTier(path string, perm FSPermission) error {
	switch perm {
	case AdminOnlyPermission, AdminOnlyExecPermission:
		// Set only admin rights, remove all others.
		return acl.Apply(
			path,
			true,
			false,
			acl.GrantSid(windows.GENERIC_ALL|windows.STANDARD_RIGHTS_ALL, systemSID),
			acl.GrantSid(windows.GENERIC_ALL|windows.STANDARD_RIGHTS_ALL, adminsSID),
		)
	case PublicReadPermission, PublicReadExecPermission:
		// Set admin rights and read/execute rights for users, remove all others.
		return acl.Apply(
			path,
			true,
			false,
			acl.GrantSid(windows.GENERIC_ALL|windows.STANDARD_RIGHTS_ALL, systemSID),
			acl.GrantSid(windows.GENERIC_ALL|windows.STANDARD_RIGHTS_ALL, adminsSID),
			acl.GrantSid(windows.GENERIC_READ|windows.GENERIC_EXECUTE, usersSID),
		)
	case PublicWritePermission, PublicWriteExecPermission:
		// Set full control to admin and regular users. Guest users will not have access.
		return acl.Apply(
			path,
			true,
			false,
			acl.GrantSid(windows.GENERIC_ALL|windows.STANDARD_RIGHTS_ALL, systemSID),
			acl.GrantSid(windows.GENERIC_ALL|windows.STANDARD_RIGHTS_ALL, adminsSID),
			acl.GrantSid(windows.GENERIC_ALL|windows.STANDARD_RIGHTS_ALL, usersSID),
		)
	}

	return nil
}

// restorePreviousPermissions puts the DACL that was stored in sd back in place and
// re-enables inheritance, which applying a permission tier has turned off.
//
// A security descriptor that was read with DACL_SECURITY_INFORMATION reports a NULL
// DACL - the fully permissive one that grants everyone full access - as "DACL
// present, but nil", so a nil return value from DACL is a valid previous state and
// not an error (errors then come as ERROR_OBJECT_NOT_FOUND, see
// windows.SECURITY_DESCRIPTOR.DACL). Such an object is restored by asking for a
// NULL DACL again, which means passing nil as the DACL. Restoring an empty (but
// non-nil) ACL instead would deny everyone, the exact opposite of what the object
// had before - and failing the restore would leave the tier in place and the
// calling process locked out of its own object.
func restorePreviousPermissions(path string, sd *windows.SECURITY_DESCRIPTOR) error {
	dacl, _, err := sd.DACL()
	if err != nil {
		return fmt.Errorf("failed to read the previous DACL: %w", err)
	}

	// Applying a tier protects the DACL, so the object does not inherit from its
	// parent directory anymore. Restoring the previous entries and turning the
	// protection off has to happen in a single call: turning the protection off
	// alone demands a right that the object does not grant anymore.
	//
	// dacl is nil for an object that had a NULL DACL; the call below then writes a
	// NULL DACL again, which is what grants everyone access before the tier.
	if err := windows.SetNamedSecurityInfo(
		path,
		windows.SE_FILE_OBJECT,
		windows.DACL_SECURITY_INFORMATION|windows.UNPROTECTED_DACL_SECURITY_INFORMATION,
		nil,
		nil,
		dacl,
		nil,
	); err != nil {
		return fmt.Errorf("failed to restore the previous DACL: %w", err)
	}
	runtime.KeepAlive(sd)

	return nil
}

// callerAccess is the result of probing whether the current process can work with
// a file system object.
type callerAccess int

const (
	// callerAccessUnknown means that the probe itself failed, so nothing can be
	// said about the access of the current process.
	callerAccessUnknown callerAccess = iota
	// callerAccessGranted means that the current process can write to, and delete,
	// the object.
	callerAccessGranted
	// callerAccessDenied means that the current process provably cannot write to,
	// or delete, the object.
	callerAccessDenied
)

// probePermissionCallerAccess probes the access of the current process to path.
//
// It is a variable so that tests can emulate a privileged caller: an unprivileged
// process cannot gain the rights of an elevated one, so the behaviour for elevated
// processes cannot be exercised otherwise.
var probePermissionCallerAccess = probeCallerAccess

// probeCallerAccess checks whether the current process can still write to and
// delete the given file or directory.
func probeCallerAccess(path string) callerAccess {
	info, err := os.Stat(path)
	if err != nil {
		return callerAccessUnknown
	}

	if info.IsDir() {
		return probeDirectoryAccess(path)
	}
	return probeFileAccess(path)
}

// probeDirectoryAccess checks that the current process can create and remove files
// in dir, and that it can still delete dir itself.
func probeDirectoryAccess(dir string) callerAccess {
	// Creating and removing a real file is the access the caller needs to keep
	// working with the directory, so probe exactly that.
	probeFile, err := os.CreateTemp(dir, ".portmaster-access-probe-*")
	if err != nil {
		return handleProbeError(err)
	}
	probePath := probeFile.Name()
	_ = probeFile.Close()
	if err := os.Remove(probePath); err != nil {
		return handleProbeError(err)
	}

	// Creating and removing the file above already proved the FILE_ADD_FILE and the
	// FILE_DELETE_CHILD rights. Removing the directory itself additionally needs the
	// DELETE right on it, so probe that too.
	if err := probeDeleteAccess(dir, true); err != nil {
		return handleProbeError(err)
	}

	return callerAccessGranted
}

// probeFileAccess checks that the current process can still write to and delete
// the given file.
func probeFileAccess(path string) callerAccess {
	file, err := os.OpenFile(path, os.O_RDWR, 0)
	if err != nil {
		return handleProbeError(err)
	}
	_ = file.Close()

	if err := probeDeleteAccess(path, false); err != nil {
		return handleProbeError(err)
	}

	return callerAccessGranted
}

// probeDeleteAccess opens path with the DELETE access right, which is needed to
// remove it again.
func probeDeleteAccess(path string, isDir bool) error {
	name, err := windows.UTF16PtrFromString(path)
	if err != nil {
		return err
	}

	access := uint32(windows.DELETE)
	var flags uint32
	if isDir {
		access |= windows.FILE_WRITE_DATA
		flags = windows.FILE_FLAG_BACKUP_SEMANTICS
	}
	shareMode := uint32(windows.FILE_SHARE_READ | windows.FILE_SHARE_WRITE | windows.FILE_SHARE_DELETE)

	handle, err := windows.CreateFile(name, access, shareMode, nil, windows.OPEN_EXISTING, flags, 0)
	if err != nil {
		return err
	}

	return windows.CloseHandle(handle)
}

// handleProbeError translates a probe error into a callerAccess value.
func handleProbeError(err error) callerAccess {
	if isAccessDeniedError(err) {
		return callerAccessDenied
	}
	// Any other error (a sharing violation for example) says nothing about the
	// permissions of the object, so the probe is inconclusive.
	return callerAccessUnknown
}

// isAccessDeniedError reports whether err is caused by missing permissions.
func isAccessDeniedError(err error) bool {
	return errors.Is(err, fs.ErrPermission) || errors.Is(err, windows.ERROR_ACCESS_DENIED)
}

var (
	skippedPermissionTierLock sync.Mutex
	skippedPermissionTierSeen = make(map[string]struct{})
)

// logSkippedPermissionTier logs that the permission tier was not applied to path.
// It logs once per path, so that repeatedly ensuring a directory structure does
// not flood the log.
func logSkippedPermissionTier(path string, perm FSPermission) {
	skippedPermissionTierLock.Lock()
	_, alreadyLogged := skippedPermissionTierSeen[path]
	skippedPermissionTierSeen[path] = struct{}{}
	skippedPermissionTierLock.Unlock()

	if alreadyLogged {
		return
	}

	slog.Warn(
		"utils: not applying permission tier, it would take the access of the current process to the object away (the process is not running with elevated rights, so the tier cannot be enforced anyway)",
		"path", path,
		"perm", perm,
	)
}
