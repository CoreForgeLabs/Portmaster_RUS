package updates

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"testing"

	"github.com/safing/portmaster/base/utils"
)

func TestIsLockedOrPermissionError(t *testing.T) {
	t.Parallel()

	testCases := []struct {
		name     string
		err      error
		expected bool
	}{
		{
			name:     "nil",
			err:      nil,
			expected: false,
		},
		{
			name:     "plain error",
			err:      errors.New("disk on fire"),
			expected: false,
		},
		{
			name:     "not exist is not a lock",
			err:      &os.PathError{Op: "open", Path: "file", Err: fs.ErrNotExist},
			expected: false,
		},
		{
			name:     "permission denied",
			err:      &os.PathError{Op: "open", Path: "file", Err: fs.ErrPermission},
			expected: true,
		},
		{
			name:     "wrapped permission denied",
			err:      fmt.Errorf("write temp dst file: %w", &os.PathError{Op: "open", Path: "file", Err: fs.ErrPermission}),
			expected: true,
		},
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

// TestPermissionTierKeepsWriteAccess verifies that the cached answer of
// permissionTierKeepsWriteAccess matches what really happens: it must report
// false exactly when applying the permission tier takes our write access away.
func TestPermissionTierKeepsWriteAccess(t *testing.T) {
	t.Parallel()

	tiers := []utils.FSPermission{
		utils.AdminOnlyPermission,
		utils.AdminOnlyExecPermission,
		utils.PublicReadPermission,
		utils.PublicReadExecPermission,
		utils.PublicWritePermission,
		utils.PublicWriteExecPermission,
	}

	for _, tier := range tiers {
		tier := tier

		t.Run(fmt.Sprintf("tier_%d", tier), func(t *testing.T) {
			t.Parallel()

			probeFile := filepath.Join(t.TempDir(), "probe")
			if err := os.WriteFile(probeFile, []byte("probe"), 0o600); err != nil {
				t.Fatalf("failed to create probe file: %s", err)
			}
			if err := utils.SetFilePermission(probeFile, tier); err != nil {
				t.Fatalf("failed to set permission tier %d: %s", tier, err)
			}

			handle, openErr := os.OpenFile(probeFile, os.O_RDWR, 0)
			if openErr == nil {
				_ = handle.Close()
			}
			keepsWriteAccess := openErr == nil

			if got := permissionTierKeepsWriteAccess(tier); got != keepsWriteAccess {
				t.Fatalf("permissionTierKeepsWriteAccess(%d) = %t, but writing is possible after applying the tier: %t", tier, got, keepsWriteAccess)
			}
		})
	}
}

// TestApplyFilePermissionKeepsAccess verifies that files the updater writes are
// still usable by the updater afterwards.
func TestApplyFilePermissionKeepsAccess(t *testing.T) {
	t.Parallel()

	file := filepath.Join(t.TempDir(), "artifact")
	if err := os.WriteFile(file, []byte("artifact"), 0o600); err != nil {
		t.Fatalf("failed to create file: %s", err)
	}

	if err := applyFilePermission(file, utils.PublicReadPermission); err != nil {
		t.Fatalf("failed to apply file permission: %s", err)
	}

	handle, err := os.OpenFile(file, os.O_RDWR, 0)
	if err != nil {
		t.Fatalf("file written by the updater is not writable anymore: %s", err)
	}
	_ = handle.Close()

	if err := os.Remove(file); err != nil {
		t.Fatalf("file written by the updater cannot be removed anymore: %s", err)
	}
}

// TestEnsureDirectoryKeepsDirectoryWritable verifies that the directories
// created by ensureDirectory can be written to by the updater.
func TestEnsureDirectoryKeepsDirectoryWritable(t *testing.T) {
	t.Parallel()

	dir := filepath.Join(t.TempDir(), "purge")
	if err := ensureDirectory(dir, utils.PublicReadExecPermission); err != nil {
		t.Fatalf("failed to ensure directory: %s", err)
	}

	probeFile := filepath.Join(dir, "probe")
	if err := os.WriteFile(probeFile, []byte("probe"), 0o600); err != nil {
		t.Fatalf("directory created by ensureDirectory is not writable by the updater: %s", err)
	}
	if err := os.Remove(probeFile); err != nil {
		t.Fatalf("file in directory created by ensureDirectory cannot be removed: %s", err)
	}

	// A file in the way must be replaced by a directory, like utils.EnsureDirectory.
	pathWithFile := filepath.Join(t.TempDir(), "in_the_way")
	if err := os.WriteFile(pathWithFile, []byte("file"), 0o600); err != nil {
		t.Fatalf("failed to create file in the way: %s", err)
	}
	if err := ensureDirectory(pathWithFile, utils.PublicReadExecPermission); err != nil {
		t.Fatalf("failed to replace file with directory: %s", err)
	}
	if info, err := os.Stat(pathWithFile); err != nil || !info.IsDir() {
		t.Fatalf("expected a directory at %s, got %v (err: %v)", pathWithFile, info, err)
	}
}

func TestRemoveDirectoryTreeRemovesEverything(t *testing.T) {
	t.Parallel()

	updater := &Updater{cfg: Config{Name: "Test"}}

	purgeDir := filepath.Join(t.TempDir(), "purge")
	if err := os.MkdirAll(filepath.Join(purgeDir, "sub", "deeper"), 0o700); err != nil {
		t.Fatalf("failed to prepare directory: %s", err)
	}
	for _, file := range []string{
		filepath.Join(purgeDir, "leftover.zip"),
		filepath.Join(purgeDir, "sub", "leftover.bin"),
		filepath.Join(purgeDir, "sub", "deeper", "leftover.dat"),
	} {
		if err := os.WriteFile(file, []byte("leftover"), 0o600); err != nil {
			t.Fatalf("failed to prepare file: %s", err)
		}
	}

	if err := updater.removeDirectoryTree(purgeDir); err != nil {
		t.Fatalf("failed to remove directory tree: %s", err)
	}
	if _, err := os.Stat(purgeDir); !os.IsNotExist(err) {
		t.Fatalf("expected %s to be removed, got err: %v", purgeDir, err)
	}

	// Removing a directory that does not exist must not be an error.
	if err := updater.removeDirectoryTree(purgeDir); err != nil {
		t.Fatalf("removing a missing directory must not fail: %s", err)
	}
}
