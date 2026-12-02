package updates

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/safing/portmaster/base/notifications"
	"github.com/safing/portmaster/service/mgr"
	"github.com/safing/portmaster/service/ui"
)

type testInstance struct{}

func (i *testInstance) Restart()                                    {}
func (i *testInstance) Shutdown()                                   {}
func (i *testInstance) Notifications() *notifications.Notifications { return nil }
func (i *testInstance) Ready() bool                                 { return true }
func (i *testInstance) SetCmdLineOperation(f func() error)          {}
func (i *testInstance) UI() *ui.UI                                  { return nil }

// newUpdaterForTest returns an updater that works exclusively on the given
// directories. All tests have to create them with t.TempDir(): the update
// procedure must never depend on other tests or on the content of the system
// temp directory, and t.TempDir() additionally verifies that everything the
// updater creates can be cleaned up again.
func newUpdaterForTest(t *testing.T, installedDir, downloadDir, purgeDir string) *Updater {
	t.Helper()

	updater, err := New(&testInstance{}, "Test", Config{
		Name:              "Test",
		Directory:         installedDir,
		DownloadDirectory: downloadDir,
		PurgeDirectory:    purgeDir,
		IndexFile:         "index.json",
		AutoDownload:      true,
		AutoApply:         true,
	})
	if err != nil {
		t.Fatalf("failed to create updater: %s", err)
	}

	return updater
}

// runUpdate runs the update and upgrade procedure once, like the module does.
func runUpdate(u *Updater) error {
	m := mgr.New("updates test")

	return m.Do("update and upgrade", func(w *mgr.WorkerCtx) error {
		return u.updateAndUpgrade(w, nil, false, false)
	})
}

// assertClean fails if path still exists and contains entries.
func assertClean(t *testing.T, path string) {
	t.Helper()

	entries, err := os.ReadDir(path)
	switch {
	case os.IsNotExist(err):
		// Already gone, which is what a successful cleanup does.
		return
	case err != nil:
		t.Fatalf("failed to list %s: %s", path, err)
	}

	for _, entry := range entries {
		t.Errorf("expected %s to be cleaned up, but it still contains %q", path, entry.Name())
	}
}

// assertDeletable removes every file below dir and fails if one of them cannot be
// removed. This guards against the updater applying permissions that take its own
// delete right away: an installed file that cannot be removed can never be
// replaced by a later update.
func assertDeletable(t *testing.T, dir string) {
	t.Helper()

	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatalf("failed to list %s: %s", dir, err)
	}

	for _, entry := range entries {
		path := filepath.Join(dir, entry.Name())
		if entry.IsDir() {
			assertDeletable(t, path)
			continue
		}
		if err := os.Remove(path); err != nil {
			t.Errorf("file %s installed by the updater cannot be removed again: %s", path, err)
		}
	}
}

func TestPerformUpdate(t *testing.T) {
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

	if err := runUpdate(updater); err != nil {
		t.Fatalf("update and upgrade failed: %s", err)
	}

	// The current version must now be the new one.
	newIndex, err := LoadIndex(filepath.Join(installedDir, "index.json"), updater.cfg.Platform, nil)
	if err != nil {
		t.Fatalf("failed to load installed index: %s", err)
	}
	if newIndex.Version != "1.0.1" {
		t.Fatalf("expected version 1.0.1, found %s", newIndex.Version)
	}

	// All installed artifacts must match the new index.
	if err := newIndex.VerifyArtifacts(installedDir); err != nil {
		t.Fatalf("installed artifacts are not intact: %s", err)
	}

	// A successful upgrade must not leave the purge or download directory behind.
	assertClean(t, purgeDir)
	assertClean(t, downloadDir)

	// Everything the updater installed must still be removable by us, otherwise
	// the next upgrade cannot replace it. This also verifies that t.TempDir()
	// cleanup below succeeds.
	assertDeletable(t, installedDir)
}

func TestPerformUpdateRepairsCorruptedResourcesAtSameVersion(t *testing.T) {
	t.Parallel()

	installedDir := t.TempDir()
	downloadDir := t.TempDir()
	purgeDir := t.TempDir()

	published := time.Now()
	if err := GenerateMockFolder(installedDir, "Test", "1.0.0", published); err != nil {
		t.Fatalf("failed to generate installed folder: %s", err)
	}
	if err := GenerateMockFolder(downloadDir, "Test", "1.0.0", published); err != nil {
		t.Fatalf("failed to generate download folder: %s", err)
	}
	if err := os.WriteFile(filepath.Join(installedDir, "portmaster"), []byte("corrupted"), 0o600); err != nil {
		t.Fatalf("failed to corrupt installed artifact: %s", err)
	}

	updater := newUpdaterForTest(t, installedDir, downloadDir, purgeDir)
	if updater.corruptedInstallation == nil {
		t.Fatal("expected corrupted installation to be detected")
	}

	if err := runUpdate(updater); err != nil {
		t.Fatalf("repairing the corrupted resources failed: %s", err)
	}

	if updater.corruptedInstallation != nil {
		t.Fatalf("expected corruption state to be cleared, got %v", updater.corruptedInstallation)
	}
	if err := updater.index.VerifyArtifacts(installedDir); err != nil {
		t.Fatalf("expected installed artifacts to be repaired: %s", err)
	}

	// The repair is an upgrade too, so nothing may be left behind.
	assertClean(t, purgeDir)
	assertClean(t, downloadDir)
	assertDeletable(t, installedDir)
}

// GenerateMockFolder generates mock index folder for testing.
func GenerateMockFolder(dir, name, version string, published time.Time) error {
	// Make sure dir exists
	_ = os.MkdirAll(dir, 0o750)

	// Each file gets unique content so their SHA256 hashes differ.
	// gatherExistingFiles keys files by hash, so identical content would
	// cause all but one file to be lost from the lookup map.
	mockFiles := map[string][]byte{
		"portmaster":      []byte("mock:portmaster"),
		"portmaster-core": []byte("mock:portmaster-core"),
		"portmaster.zip":  []byte("mock:portmaster.zip"),
		"assets.zip":      []byte("mock:assets.zip"),
	}
	for filename, content := range mockFiles {
		if err := os.WriteFile(filepath.Join(dir, filename), content, 0o600); err != nil {
			return err
		}
	}

	index, err := GenerateIndexFromDir(dir, IndexScanConfig{
		Name:    name,
		Version: version,
	})
	if err != nil {
		return err
	}
	index.Published = published

	indexJSON, err := json.MarshalIndent(index, "", "  ")
	if err != nil {
		return err
	}

	return os.WriteFile(filepath.Join(dir, "index.json"), indexJSON, 0o600)
}
