//go:build windows

package updates

import (
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"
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
