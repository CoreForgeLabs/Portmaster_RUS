//go:build windows

package utils

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/hectane/go-acl"
	"golang.org/x/sys/windows"
)

// The tests in this file pin down that applying a permission tier never takes the
// access that the calling process already has to the object away. On a machine
// without elevated rights this is the regular case: the "Users" group only gets
// read and execute rights, while the owner of the object would lose write and
// delete access to its own files (see SetFilePermission).

// writeFileInside creates, writes to and removes a file in dir.
func writeFileInside(t *testing.T, dir string) {
	t.Helper()

	path := filepath.Join(dir, "probe")
	if err := os.WriteFile(path, []byte("probe"), 0o600); err != nil {
		t.Fatalf("cannot create a file in %s anymore: %s", dir, err)
	}
	if err := os.Remove(path); err != nil {
		t.Fatalf("cannot remove a file from %s anymore: %s", dir, err)
	}
}

// assertFileWritable checks that the file can be written to and deleted.
func assertFileWritable(t *testing.T, path string) {
	t.Helper()

	file, err := os.OpenFile(path, os.O_RDWR, 0)
	if err != nil {
		t.Fatalf("%s is not writable anymore: %s", path, err)
	}
	if _, err := file.WriteString("x"); err != nil {
		_ = file.Close()
		t.Fatalf("%s cannot be written to anymore: %s", path, err)
	}
	if err := file.Close(); err != nil {
		t.Fatalf("failed to close %s: %s", path, err)
	}
	if err := os.Remove(path); err != nil {
		t.Fatalf("%s cannot be removed anymore: %s", path, err)
	}
}

// daclSDDL returns the DACL of path in SDDL form and whether the DACL is
// protected, which turns inheritance from the parent directory off.
func daclSDDL(t *testing.T, path string) (sddl string, protected bool) {
	t.Helper()

	sd, err := windows.GetNamedSecurityInfo(path, windows.SE_FILE_OBJECT, windows.DACL_SECURITY_INFORMATION)
	if err != nil {
		t.Fatalf("failed to read the security descriptor of %s: %s", path, err)
	}
	if sd == nil {
		t.Fatalf("no security descriptor for %s", path)
	}

	control, _, err := sd.Control()
	if err != nil {
		t.Fatalf("failed to read the control bits of %s: %s", path, err)
	}

	return sd.String(), control&windows.SE_DACL_PROTECTED != 0
}

// currentUserSIDString returns the SID of the user the current process runs as.
func currentUserSIDString(t *testing.T) string {
	t.Helper()

	sid, err := currentUserSID()
	if err != nil {
		t.Fatalf("failed to read the SID of the current user: %s", err)
	}

	return sid.String()
}

// TestSetFilePermissionKeepsDirectoryAccess reproduces the reported bug: a process
// without elevated rights must be able to create and remove files in its own
// directory after a permission tier has been applied to it.
func TestSetFilePermissionKeepsDirectoryAccess(t *testing.T) {
	parent := t.TempDir()

	for _, perm := range []FSPermission{PublicReadExecPermission, AdminOnlyExecPermission, PublicReadPermission} {
		perm := perm

		t.Run(permName(perm), func(t *testing.T) {
			dir := filepath.Join(parent, "dir-"+permName(perm))
			if err := os.MkdirAll(dir, 0o755); err != nil {
				t.Fatalf("failed to create directory: %s", err)
			}
			// A file that exists before the tier is applied must stay deletable.
			existingFile := filepath.Join(dir, "existing")
			if err := os.WriteFile(existingFile, []byte("existing"), 0o600); err != nil {
				t.Fatalf("failed to create file: %s", err)
			}

			if err := SetFilePermission(dir, perm); err != nil {
				t.Fatalf("SetFilePermission(%s) = %s, expected no error", permName(perm), err)
			}

			writeFileInside(t, dir)
			if err := os.Remove(existingFile); err != nil {
				t.Fatalf("cannot remove a file that was created before applying the tier: %s", err)
			}
			// Removing the directory itself needs the DELETE right on it.
			if err := os.Remove(dir); err != nil {
				t.Fatalf("cannot remove the directory itself anymore: %s", err)
			}
		})
	}
}

// TestSetFilePermissionKeepsFileAccess verifies the same for files: a file the
// process wrote must stay writable and deletable after a tier has been applied.
func TestSetFilePermissionKeepsFileAccess(t *testing.T) {
	dir := t.TempDir()

	for _, perm := range []FSPermission{PublicReadPermission, AdminOnlyPermission, PublicReadExecPermission} {
		perm := perm

		t.Run(permName(perm), func(t *testing.T) {
			path := filepath.Join(dir, "file-"+permName(perm))
			if err := os.WriteFile(path, []byte("data"), 0o600); err != nil {
				t.Fatalf("failed to create file: %s", err)
			}

			if err := SetFilePermission(path, perm); err != nil {
				t.Fatalf("SetFilePermission(%s) = %s, expected no error", permName(perm), err)
			}

			assertFileWritable(t, path)
		})
	}
}

// TestSetFilePermissionRestoresInheritance verifies that the previous permissions
// are not only replaced by another set, but that the object ends up exactly where
// it started: with the inherited entries of its parent directory.
func TestSetFilePermissionRestoresInheritance(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "dir")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatalf("failed to create directory: %s", err)
	}

	sddlBefore, protectedBefore := daclSDDL(t, dir)
	if protectedBefore {
		t.Fatalf("the test directory already has a protected DACL, cannot check the restore")
	}

	if err := SetFilePermission(dir, PublicReadExecPermission); err != nil {
		t.Fatalf("SetFilePermission(PublicReadExecPermission) = %s, expected no error", err)
	}

	sddlAfter, protectedAfter := daclSDDL(t, dir)
	if protectedAfter {
		t.Errorf("the DACL of %s is still protected, so inheritance from the parent directory was not restored", dir)
	}
	if sddlAfter != sddlBefore {
		t.Errorf("the permissions of %s were not restored:\nbefore: %s\nafter:  %s", dir, sddlBefore, sddlAfter)
	}
}

// setNullDACL gives path the fully permissive NULL DACL: the object carries no
// access control entries at all, which grants everyone full access.
func setNullDACL(t *testing.T, path string) {
	t.Helper()

	if err := windows.SetNamedSecurityInfo(
		path,
		windows.SE_FILE_OBJECT,
		windows.DACL_SECURITY_INFORMATION|windows.UNPROTECTED_DACL_SECURITY_INFORMATION,
		nil,
		nil,
		nil,
		nil,
	); err != nil {
		t.Fatalf("failed to set a NULL DACL on %s: %s", path, err)
	}
}

// daclIsNull reports whether path carries a NULL DACL, which is the fully
// permissive one.
func daclIsNull(t *testing.T, path string) bool {
	t.Helper()

	sd, err := windows.GetNamedSecurityInfo(path, windows.SE_FILE_OBJECT, windows.DACL_SECURITY_INFORMATION)
	if err != nil {
		t.Fatalf("failed to read the security descriptor of %s: %s", path, err)
	}
	if sd == nil {
		t.Fatalf("no security descriptor for %s", path)
	}

	dacl, _, err := sd.DACL()
	if err != nil {
		t.Fatalf("failed to read the DACL of %s: %s", path, err)
	}

	return dacl == nil
}

// TestSetFilePermissionKeepsAccessWithNullDacl reproduces the second half of the
// reported bug: an object whose DACL is NULL - the fully permissive one - lost the
// access of the process when a tier was applied, and the rollback failed with "the
// object had no DACL" while the tier stayed in place. The file of the process was
// locked for good: no read, no write, no delete.
//
// The rollback therefore has to support a NULL DACL and put exactly that NULL DACL
// back, and the tier has to be reported as skipped instead of as an error.
func TestSetFilePermissionKeepsAccessWithNullDacl(t *testing.T) {
	for _, perm := range []FSPermission{AdminOnlyPermission, PublicReadPermission} {
		perm := perm

		t.Run(permName(perm), func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "null-dacl-"+permName(perm))
			if err := os.WriteFile(path, []byte("data"), 0o600); err != nil {
				t.Fatalf("failed to create file: %s", err)
			}
			setNullDACL(t, path)
			if !daclIsNull(t, path) {
				t.Fatalf("the test setup did not produce a NULL DACL on %s", path)
			}
			sddlBefore, _ := daclSDDL(t, path)

			// The tier is not enforceable by this process, so it must be rolled
			// back - and rolling back a NULL DACL is not an error.
			if err := SetFilePermission(path, perm); err != nil {
				t.Fatalf("SetFilePermission(%s) = %s, expected no error", permName(perm), err)
			}

			// The object must carry the NULL DACL again, byte for byte the same
			// security descriptor as before the tier.
			if !daclIsNull(t, path) {
				t.Errorf("the DACL of %s is not NULL anymore after the rollback, the tier was left in place", path)
			}
			if sddlAfter, _ := daclSDDL(t, path); sddlAfter != sddlBefore {
				t.Errorf("the security descriptor of %s was not restored, before: %s, after: %s", path, sddlBefore, sddlAfter)
			}

			// And the process must still be able to use its own file: write to it
			// and delete it.
			assertFileWritable(t, path)
		})
	}
}

// TestSetFilePermissionIsIdempotent verifies that applying a tier repeatedly does
// not break the access of the process.
func TestSetFilePermissionIsIdempotent(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "dir")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatalf("failed to create directory: %s", err)
	}
	file := filepath.Join(dir, "file")
	if err := os.WriteFile(file, []byte("data"), 0o600); err != nil {
		t.Fatalf("failed to create file: %s", err)
	}

	for i := 0; i < 3; i++ {
		if err := SetFilePermission(dir, PublicReadExecPermission); err != nil {
			t.Fatalf("apply #%d to directory: %s", i, err)
		}
		if err := SetFilePermission(file, PublicReadPermission); err != nil {
			t.Fatalf("apply #%d to file: %s", i, err)
		}

		// The object must stay usable in every round.
		writeFileInside(t, dir)
		assertFileWritable(t, file)
		// Recreate the file for the next round.
		if err := os.WriteFile(file, []byte("data"), 0o600); err != nil {
			t.Fatalf("failed to recreate file in round %d: %s", i, err)
		}
	}
}

// TestSetFilePermissionAppliesTierWhenAccessIsKept verifies that the tier is still
// enforced when it does not take the access of the process away. The
// PublicWriteExecPermission tier grants the Users group full control, so this is
// the case for a process without elevated rights too.
func TestSetFilePermissionAppliesTierWhenAccessIsKept(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "dir")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatalf("failed to create directory: %s", err)
	}
	currentUser := currentUserSIDString(t)

	if err := SetFilePermission(dir, PublicWriteExecPermission); err != nil {
		t.Fatalf("SetFilePermission(PublicWriteExecPermission) = %s, expected no error", err)
	}

	// The tier replaces the whole, inherited DACL: it is protected and the entry
	// of the current user - which it got from its parent - is gone.
	sddl, protected := daclSDDL(t, dir)
	if !protected {
		t.Errorf("the DACL of %s is not protected, the tier has not been applied", dir)
	}
	if strings.Contains(sddl, currentUser) {
		t.Errorf("the DACL of %s still contains the inherited entry of the current user (%s), the tier has not been applied: %s", dir, currentUser, sddl)
	}

	// And the process still has to be able to work with the directory.
	writeFileInside(t, dir)

	// The same holds for a file.
	file := filepath.Join(dir, "file")
	if err := os.WriteFile(file, []byte("data"), 0o600); err != nil {
		t.Fatalf("failed to create file: %s", err)
	}
	if err := SetFilePermission(file, PublicWritePermission); err != nil {
		t.Fatalf("SetFilePermission(PublicWritePermission) = %s, expected no error", err)
	}
	sddlFile, protectedFile := daclSDDL(t, file)
	if !protectedFile {
		t.Errorf("the DACL of %s is not protected, the tier has not been applied", file)
	}
	if strings.Contains(sddlFile, currentUser) {
		t.Errorf("the DACL of %s still contains the inherited entry of the current user (%s), the tier has not been applied: %s", file, currentUser, sddlFile)
	}
	assertFileWritable(t, file)
}

// TestSetFilePermissionAppliesTierForPrivilegedCaller documents that a caller that
// keeps its access gets the tier applied without a rollback.
//
// The access probe of SetFilePermission is stubbed here: an unprivileged process
// cannot take the rights of an elevated one, so the "elevated process" case cannot
// be reached for real. The test verifies that the tier is applied unchanged when
// the probe reports that the caller keeps its access.
func TestSetFilePermissionAppliesTierForPrivilegedCaller(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "dir")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatalf("failed to create directory: %s", err)
	}
	currentUser := currentUserSIDString(t)

	// This process is not elevated for real, so the applied tier takes its access
	// away. Give it back, otherwise the temporary directory cannot be cleaned up.
	t.Cleanup(func() {
		probePermissionCallerAccess = probeCallerAccess
		if err := grantCurrentUserFullControl(dir); err != nil {
			t.Errorf("failed to give the current user access to %s back: %s", dir, err)
		}
	})
	probePermissionCallerAccess = func(string) callerAccess {
		return callerAccessGranted
	}

	if err := SetFilePermission(dir, PublicReadExecPermission); err != nil {
		t.Fatalf("SetFilePermission(PublicReadExecPermission) = %s, expected no error", err)
	}

	sddl, protected := daclSDDL(t, dir)
	if !protected {
		t.Errorf("the DACL of %s is not protected, the tier has not been applied", dir)
	}
	if strings.Contains(sddl, currentUser) {
		t.Errorf("the DACL of %s still contains the inherited entry of the current user (%s), the tier has not been applied: %s", dir, currentUser, sddl)
	}

	// The tier of the privileged caller has really been applied: this process does
	// not lose its access for real, it only pretends not to.
	if err := os.WriteFile(filepath.Join(dir, "probe"), []byte("probe"), 0o600); err == nil {
		t.Errorf("the process can still write to %s, so the tier was not applied", dir)
	}

	if err := grantCurrentUserFullControl(dir); err != nil {
		t.Fatalf("failed to give the current user access back: %s", err)
	}
	writeFileInside(t, dir)
}

// TestSetFilePermissionKeepsAccessForPreexistingDeniedAccess verifies that a tier
// is not skipped just because the process had no access to the object before: the
// tier is only skipped when it takes access away.
func TestSetFilePermissionKeepsAccessForPreexistingDeniedAccess(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "dir")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatalf("failed to create directory: %s", err)
	}
	currentUser := currentUserSIDString(t)

	t.Cleanup(func() {
		probePermissionCallerAccess = probeCallerAccess
		if err := grantCurrentUserFullControl(dir); err != nil {
			t.Errorf("failed to give the current user access to %s back: %s", dir, err)
		}
	})
	// Pretend that the process had no access to the object before the tier was
	// applied: the historic behaviour of enforcing the tier must be kept.
	probePermissionCallerAccess = func(string) callerAccess {
		return callerAccessDenied
	}

	if err := SetFilePermission(dir, PublicReadExecPermission); err != nil {
		t.Fatalf("SetFilePermission(PublicReadExecPermission) = %s, expected no error", err)
	}

	sddl, protected := daclSDDL(t, dir)
	if !protected {
		t.Errorf("the DACL of %s is not protected, the tier has not been applied", dir)
	}
	if strings.Contains(sddl, currentUser) {
		t.Errorf("the DACL of %s still contains the inherited entry of the current user (%s), the tier has not been applied: %s", dir, currentUser, sddl)
	}
}

// grantCurrentUserFullControl gives the current user full control of path, so that
// a test can undo the effect of a permission tier that was applied to the object.
func grantCurrentUserFullControl(path string) error {
	currentUser, err := currentUserSID()
	if err != nil {
		return err
	}

	return acl.Apply(
		path,
		true,
		true,
		acl.GrantSid(windows.GENERIC_ALL|windows.STANDARD_RIGHTS_ALL, currentUser),
	)
}

// currentUserSID returns the security identifier of the user the current process is
// running as.
func currentUserSID() (*windows.SID, error) {
	tokenUser, err := windows.GetCurrentProcessToken().GetTokenUser()
	if err != nil {
		return nil, err
	}

	return tokenUser.User.Sid, nil
}

// permName returns a readable name for a permission tier, so that test failures
// name the tier that broke.
func permName(perm FSPermission) string {
	switch perm {
	case AdminOnlyPermission:
		return "AdminOnly"
	case AdminOnlyExecPermission:
		return "AdminOnlyExec"
	case PublicReadPermission:
		return "PublicRead"
	case PublicReadExecPermission:
		return "PublicReadExec"
	case PublicWritePermission:
		return "PublicWrite"
	case PublicWriteExecPermission:
		return "PublicWriteExec"
	}

	return "Unknown"
}
