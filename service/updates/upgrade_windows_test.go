//go:build windows

package updates

import (
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/safing/portmaster/base/utils"
	"golang.org/x/sys/windows"
)

// holdFileExclusively opens path with an exclusive sharing mode, so that every
// other access to it - including rename and delete - fails with a sharing
// violation. This is what a still running binary or a virus scanner does on
// Windows.
func holdFileExclusively(t *testing.T, path string) func() {
	t.Helper()

	pathPtr, err := syscall.UTF16PtrFromString(path)
	if err != nil {
		t.Fatalf("failed to convert path %s: %s", path, err)
	}

	handle, err := syscall.CreateFile(
		pathPtr,
		syscall.GENERIC_READ,
		0, // Deny every other access.
		nil,
		syscall.OPEN_EXISTING,
		syscall.FILE_ATTRIBUTE_NORMAL,
		0,
	)
	if err != nil {
		t.Fatalf("failed to open %s exclusively: %s", path, err)
	}

	return func() {
		if err := syscall.CloseHandle(handle); err != nil {
			t.Errorf("failed to close handle of %s: %s", path, err)
		}
	}
}

func TestIsLockedOrPermissionErrorWindows(t *testing.T) {
	t.Parallel()

	testCases := []struct {
		name     string
		err      error
		expected bool
	}{
		{name: "access denied", err: syscall.Errno(5), expected: true},
		{name: "sharing violation", err: syscall.Errno(32), expected: true},
		{name: "lock violation", err: syscall.Errno(33), expected: true},
		{name: "user mapped file", err: syscall.Errno(1224), expected: true},
		{name: "file not found", err: syscall.Errno(2), expected: false},
		{name: "disk full", err: syscall.Errno(112), expected: false},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()

			if got := isLockedOrPermissionError(tc.err); got != tc.expected {
				t.Errorf("isLockedOrPermissionError(%v) = %t, expected %t", tc.err, got, tc.expected)
			}
		})
	}
}

// TestRemoveDirectoryTreeKeepsLockedFile verifies that a single locked file does
// not prevent the rest of a directory from being cleaned up, and that it is
// reported as a warning instead of an error.
func TestRemoveDirectoryTreeKeepsLockedFile(t *testing.T) {
	t.Parallel()

	updater := &Updater{cfg: Config{Name: "Test"}}

	dir := filepath.Join(t.TempDir(), "purge")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		t.Fatalf("failed to prepare directory: %s", err)
	}
	lockedFile := filepath.Join(dir, "locked.bin")
	if err := os.WriteFile(lockedFile, []byte("locked"), 0o600); err != nil {
		t.Fatalf("failed to create locked file: %s", err)
	}
	staleFile := filepath.Join(dir, "stale.bin")
	if err := os.WriteFile(staleFile, []byte("stale"), 0o600); err != nil {
		t.Fatalf("failed to create stale file: %s", err)
	}

	release := holdFileExclusively(t, lockedFile)
	err := updater.removeDirectoryTree(dir)
	release()

	if err != nil {
		t.Fatalf("a locked file must not fail the cleanup: %s", err)
	}
	if _, err := os.Stat(lockedFile); err != nil {
		t.Errorf("locked file must be kept for a later retry, but it is gone: %s", err)
	}
	if _, err := os.Stat(staleFile); !os.IsNotExist(err) {
		t.Errorf("stale file must be removed, got err: %v", err)
	}
}

// TestUpgradeSurvivesLockedLeftoverInPurge verifies that an upgrade succeeds even
// when a leftover of a previous run is locked and can therefore not be removed.
func TestUpgradeSurvivesLockedLeftoverInPurge(t *testing.T) {
	t.Parallel()

	installedDir := t.TempDir()
	downloadDir := t.TempDir()
	purgeDir := t.TempDir()

	now := time.Now()
	if err := GenerateMockFolder(installedDir, "Test", "1.0.0", now); err != nil {
		t.Fatalf("failed to generate installed folder: %s", err)
	}
	if err := GenerateMockFolder(downloadDir, "Test", "1.0.1", now.Add(time.Minute)); err != nil {
		t.Fatalf("failed to generate download folder: %s", err)
	}

	lockedLeftover := filepath.Join(purgeDir, "locked-leftover.zip")
	if err := os.WriteFile(lockedLeftover, []byte("leftover"), 0o600); err != nil {
		t.Fatalf("failed to create locked leftover: %s", err)
	}
	// The name sorts behind the locked one, so that a cleanup that aborts on the
	// first error must leave this file behind and fail the test below.
	staleLeftover := filepath.Join(purgeDir, "z-stale-leftover.zip")
	if err := os.WriteFile(staleLeftover, []byte("leftover"), 0o600); err != nil {
		t.Fatalf("failed to create stale leftover: %s", err)
	}

	updater := newUpdaterForTest(t, installedDir, downloadDir, purgeDir)

	release := holdFileExclusively(t, lockedLeftover)
	upgradeErr := runUpdate(updater)
	release()

	if upgradeErr != nil {
		t.Fatalf("a locked leftover must not fail the upgrade: %s", upgradeErr)
	}

	// The new version is installed and intact.
	index, err := LoadIndex(filepath.Join(installedDir, "index.json"), updater.cfg.Platform, nil)
	if err != nil {
		t.Fatalf("failed to load installed index: %s", err)
	}
	if index.Version != "1.0.1" {
		t.Fatalf("expected version 1.0.1, found %s", index.Version)
	}
	if err := index.VerifyArtifacts(installedDir); err != nil {
		t.Fatalf("installed artifacts are not intact: %s", err)
	}

	// The stale leftover is gone, the locked one was kept for a later retry.
	if _, err := os.Stat(staleLeftover); !os.IsNotExist(err) {
		t.Errorf("stale leftover must be removed, got err: %v", err)
	}
	entries, err := os.ReadDir(purgeDir)
	if err != nil {
		t.Fatalf("failed to list purge directory: %s", err)
	}
	if len(entries) != 1 || entries[0].Name() != filepath.Base(lockedLeftover) {
		names := make([]string, 0, len(entries))
		for _, entry := range entries {
			names = append(names, entry.Name())
		}
		t.Fatalf("expected only the locked leftover to be left in the purge directory, found: %v", names)
	}

	// The locked file must become removable once the lock is gone.
	if err := os.Remove(lockedLeftover); err != nil {
		t.Fatalf("leftover cannot be removed after the lock was released: %s", err)
	}
}

// TestUpgradeRollsBackWhenAnArtifactCannotBeReplaced verifies that a locked
// artifact fails the upgrade with a clear error and that the previous version is
// restored.
func TestUpgradeRollsBackWhenAnArtifactCannotBeReplaced(t *testing.T) {
	t.Parallel()

	installedDir := t.TempDir()
	downloadDir := t.TempDir()
	purgeDir := t.TempDir()

	now := time.Now()
	if err := GenerateMockFolder(installedDir, "Test", "1.0.0", now); err != nil {
		t.Fatalf("failed to generate installed folder: %s", err)
	}
	if err := GenerateMockFolder(downloadDir, "Test", "1.0.1", now.Add(time.Minute)); err != nil {
		t.Fatalf("failed to generate download folder: %s", err)
	}

	updater := newUpdaterForTest(t, installedDir, downloadDir, purgeDir)

	downloader := NewDownloader(updater, nil)
	newIndex, err := LoadIndex(filepath.Join(downloadDir, "index.json"), updater.cfg.Platform, nil)
	if err != nil {
		t.Fatalf("failed to load new index: %s", err)
	}
	downloader.index = newIndex

	release := holdFileExclusively(t, filepath.Join(installedDir, "portmaster-core"))
	upgradeErr := updater.upgrade(downloader, true)
	release()

	if upgradeErr == nil {
		t.Fatal("upgrade must fail when an artifact cannot be replaced")
	}
	if !strings.Contains(upgradeErr.Error(), "portmaster-core") {
		t.Errorf("upgrade error must name the artifact that could not be replaced: %s", upgradeErr)
	}
	if !strings.Contains(upgradeErr.Error(), "recovery was successful") {
		t.Errorf("upgrade error must report that the rollback succeeded: %s", upgradeErr)
	}

	// The previous version must be restored and intact.
	index, err := LoadIndex(filepath.Join(installedDir, "index.json"), updater.cfg.Platform, nil)
	if err != nil {
		t.Fatalf("failed to load installed index after rollback: %s", err)
	}
	if index.Version != "1.0.0" {
		t.Fatalf("expected version 1.0.0 after rollback, found %s", index.Version)
	}
	if err := index.VerifyArtifacts(installedDir); err != nil {
		t.Fatalf("rolled back artifacts are not intact: %s", err)
	}

	// Everything is still ours to delete.
	assertDeletable(t, installedDir)
}

// TestEnsureDirectoryKeepsAccessWithNullDacl covers the directory the updater
// creates for itself (the purge directory) when it already exists with a NULL DACL
// - the fully permissive one that grants everyone full access, as a freshly
// installed directory may carry it.
//
// Applying a tier to such a directory used to leave the tier in place and fail the
// rollback, so the updater lost the access to the directory it had to clean up in
// the same run. This test pins the behaviour of the consolidated policy in
// base/utils: ensureDirectory must return without an error, the directory must stay
// writable, and the NULL DACL must be back afterwards.
func TestEnsureDirectoryKeepsAccessWithNullDacl(t *testing.T) {
	t.Parallel()

	dir := filepath.Join(t.TempDir(), "purge")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		t.Fatalf("failed to prepare directory: %s", err)
	}
	if err := windows.SetNamedSecurityInfo(
		dir,
		windows.SE_FILE_OBJECT,
		windows.DACL_SECURITY_INFORMATION|windows.UNPROTECTED_DACL_SECURITY_INFORMATION,
		nil,
		nil,
		nil,
		nil,
	); err != nil {
		t.Fatalf("failed to set a NULL DACL on %s: %s", dir, err)
	}

	if err := ensureDirectory(dir, utils.PublicReadExecPermission); err != nil {
		t.Fatalf("failed to ensure a directory with a NULL DACL: %s", err)
	}

	// The updater has to be able to use the directory: write into it, and remove
	// what it wrote.
	probe := filepath.Join(dir, "probe")
	if err := os.WriteFile(probe, []byte("probe"), 0o600); err != nil {
		t.Fatalf("the directory is not writable anymore: %s", err)
	}
	if err := os.Remove(probe); err != nil {
		t.Fatalf("a file in the directory cannot be removed anymore: %s", err)
	}

	// The tier is not enforceable by this process, so the NULL DACL must be back
	// in place instead of the tier.
	if !hasNullDacl(t, dir) {
		t.Errorf("the DACL of %s is not NULL anymore, the tier was left in place", dir)
	}
}

// hasNullDacl reports whether path carries a NULL DACL.
func hasNullDacl(t *testing.T, path string) bool {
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
