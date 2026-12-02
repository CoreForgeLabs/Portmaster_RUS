package community

// Security and reliability hardening tests for the community update channel.
//
// Every test here is written against a documented promise of
// docs/UPDATE-CHANNEL.md: only the two whitelisted files are replaced, every
// replaced file is backed up before it is touched, a failing swap rolls the
// already replaced files back, downgrades and no-op updates are refused and the
// channel is completely silent unless core/updateChannel == "community".

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// --- fake release server ---

// hardeningAPI is a configurable GitHub release API for the tests below.
type hardeningAPI struct {
	tag string

	// manifest is served as the release manifest when set.
	manifest *Manifest
	// manifestRaw overrides the manifest body (garbage, huge input, ...).
	manifestRaw []byte
	// manifestStatus answers the manifest download with an HTTP error.
	manifestStatus int
	// noManifest leaves the manifest asset out of the release.
	noManifest bool

	// Artifact payloads and the checksums the manifest announces for them.
	zipData  string
	coreData string
	zipSHA   string
	coreSHA  string

	// releaseRaw overrides the release document itself.
	releaseRaw []byte
	// slow delays every response, used for the timeout test.
	slow time.Duration
	// hugeContentLength announces a body that is far above the limit.
	hugeContentLength bool

	requests int
}

func (api *hardeningAPI) version() string {
	return strings.TrimPrefix(api.tag, "v")
}

func (api *hardeningAPI) manifestBody(t *testing.T) []byte {
	t.Helper()

	if api.manifestRaw != nil {
		return api.manifestRaw
	}
	manifest := api.manifest
	if manifest == nil {
		manifest = buildManifest(t, api.version(), api.tag, api.zipData, api.coreData, true, true)
	}
	if api.zipSHA != "" {
		manifest.RusManifest.Artifacts[0].SHA256 = api.zipSHA
		manifest.Artifacts[0].SHA256 = api.zipSHA
	}
	if api.coreSHA != "" {
		manifest.RusManifest.Artifacts[1].SHA256 = api.coreSHA
		manifest.Artifacts[1].SHA256 = api.coreSHA
	}
	data, err := json.Marshal(manifest)
	if err != nil {
		t.Fatalf("failed to marshal the test manifest: %s", err)
	}
	return data
}

func (api *hardeningAPI) client(t *testing.T) *http.Client {
	t.Helper()

	if api.tag == "" {
		api.tag = "v2.2.9-r3"
	}
	if api.zipData == "" {
		api.zipData = "new-zip"
	}
	if api.coreData == "" {
		api.coreData = "new-core"
	}

	base := testReleaseBase + "/" + api.tag

	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		api.requests++

		if api.slow > 0 {
			select {
			case <-time.After(api.slow):
			case <-r.Context().Done():
				return
			}
		}
		if api.hugeContentLength {
			w.Header().Set("Content-Length", "1000000000")
		}

		switch r.URL.Path {
		case "/repos/CoreForgeLabs/Portmaster_RUS/releases/latest":
			if api.releaseRaw != nil {
				_, _ = w.Write(api.releaseRaw)
				return
			}
			assets := []ReleaseAsset{
				{Name: TargetPortmasterZip, URL: base + "/portmaster.zip", Size: int64(len(api.zipData))},
				{Name: TargetPortmasterCore, URL: base + "/portmaster-core.exe", Size: int64(len(api.coreData))},
			}
			if !api.noManifest {
				assets = append(assets, ReleaseAsset{
					// The publisher names the manifest after the upstream version
					// ("manifest-2.2.9.json"), not after the tag.
					Name: "manifest-" + upstreamVersion(api.tag) + ".json",
					URL:  base + "/manifest-" + upstreamVersion(api.tag) + ".json",
				})
			}
			release := Release{
				TagName:     api.tag,
				HTMLURL:     "https://github.com/CoreForgeLabs/Portmaster_RUS/releases/tag/" + api.tag,
				PublishedAt: time.Date(2026, 12, 1, 10, 0, 0, 0, time.UTC),
				Assets:      assets,
			}
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(release)

		case "/CoreForgeLabs/Portmaster_RUS/releases/download/" + api.tag + "/manifest-" + upstreamVersion(api.tag) + ".json":
			if api.manifestStatus != 0 {
				http.Error(w, "manifest unavailable", api.manifestStatus)
				return
			}
			_, _ = w.Write(api.manifestBody(t))

		case "/CoreForgeLabs/Portmaster_RUS/releases/download/" + api.tag + "/portmaster.zip":
			_, _ = w.Write([]byte(api.zipData))

		case "/CoreForgeLabs/Portmaster_RUS/releases/download/" + api.tag + "/portmaster-core.exe":
			_, _ = w.Write([]byte(api.coreData))

		default:
			http.NotFound(w, r)
		}
	})

	return &http.Client{Transport: &fakeRoundTripper{handler: handler}}
}

// installWith runs a full Install against the fake API.
func (api *hardeningAPI) installWith(t *testing.T, binDir string, currentVersion string) (Config, *InstallResult, error) {
	t.Helper()

	cfg := testConfig(api.client(t), binDir)
	cfg.CurrentVersion = currentVersion
	configureTest(t, cfg)

	result, err := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true})
	return cfg, result, err
}

// blockingTransport is a transport that never answers before the request
// context expires, which is what a hanging server looks like to net/http.
type blockingTransport struct {
	delay time.Duration
}

func (bt blockingTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	select {
	case <-time.After(bt.delay):
		return nil, errors.New("test transport: response must not arrive")
	case <-req.Context().Done():
		return nil, req.Context().Err()
	}
}

// --- helpers ---

// snapshotFiles returns "name -> content" for the regular files of a directory.
func snapshotFiles(t *testing.T, dir string) map[string]string {
	t.Helper()

	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatalf("failed to read %s: %s", dir, err)
	}
	files := make(map[string]string, len(entries))
	for _, entry := range entries {
		if entry.IsDir() {
			continue
		}
		data, err := os.ReadFile(filepath.Join(dir, entry.Name()))
		if err != nil {
			t.Fatalf("failed to read %s: %s", entry.Name(), err)
		}
		files[entry.Name()] = string(data)
	}
	return files
}

// assertNoStagingFiles fails if a download staging file is left behind.
func assertNoStagingFiles(t *testing.T, dir string) {
	t.Helper()

	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatalf("failed to read %s: %s", dir, err)
	}
	for _, entry := range entries {
		if strings.HasSuffix(entry.Name(), stagedSuffix) {
			t.Errorf("leftover download staging file: %s", entry.Name())
		}
	}
}

// prepareBinDir creates a binary directory with the two whitelisted files and a
// set of files that must never be touched.
func prepareBinDir(t *testing.T) (string, map[string]string) {
	t.Helper()

	binDir := t.TempDir()
	writeFile(t, filepath.Join(binDir, TargetPortmasterZip), "old-zip")
	writeFile(t, filepath.Join(binDir, TargetPortmasterCore), "old-core")
	writeFile(t, filepath.Join(binDir, "portmaster.exe"), "keep-ui")
	writeFile(t, filepath.Join(binDir, "assets.zip"), "keep-assets")
	writeFile(t, filepath.Join(binDir, "portmaster-kext.sys"), "keep-kext")
	writeFile(t, filepath.Join(binDir, "uninstall.exe"), "keep-uninstall")
	writeFile(t, filepath.Join(binDir, "notify.wav"), "keep-data")

	return binDir, snapshotFiles(t, binDir)
}

// assertUnchanged fails if the directory content differs from the snapshot.
func assertUnchanged(t *testing.T, dir string, want map[string]string) {
	t.Helper()

	got := snapshotFiles(t, dir)
	for name, content := range want {
		if got[name] != content {
			t.Errorf("%s was modified: %q, want %q", name, got[name], content)
		}
	}
	for name := range got {
		if _, ok := want[name]; !ok {
			t.Errorf("unexpected new file in the binary directory: %s", name)
		}
	}
}

// manifestWithTargets builds a manifest whose install paths are given explicitly,
// so that hostile target names can be injected into every place that the
// installer reads a file name from.
func manifestWithTargets(t *testing.T, tag, zipTarget, coreTarget string) *Manifest {
	t.Helper()

	version := strings.TrimPrefix(tag, "v")
	base := testReleaseBase + "/" + tag

	return &Manifest{
		Name:    "Portmaster RUS",
		Version: version,
		Artifacts: []ManifestArtifact{
			{
				Filename: zipTarget,
				SHA256:   sha256Hex("new-zip"),
				URLs:     []string{base + "/portmaster.zip"},
			},
		},
		RusManifest: RusManifest{
			ManifestVersion: 1,
			Tag:             tag,
			Revision:        3,
			Artifacts: []RusArtifact{
				{
					Filename:    zipTarget,
					SHA256:      sha256Hex("new-zip"),
					Size:        int64(len("new-zip")),
					InstallPath: zipTarget,
					URLs:        []string{base + "/portmaster.zip"},
				},
				{
					Filename:    coreTarget,
					SHA256:      sha256Hex("new-core"),
					Size:        int64(len("new-core")),
					InstallPath: coreTarget,
					URLs:        []string{base + "/portmaster-core.exe"},
				},
			},
		},
	}
}

// --- 1. only the whitelisted two files may ever be written ---

// TestHardeningRejectsHostileManifestTargets proves that no file name coming
// from the manifest can make the installer write outside the binary directory or
// to a file that is not on the whitelist.
func TestHardeningRejectsHostileManifestTargets(t *testing.T) {
	// A path outside the binary directory, used to prove that a traversal or an
	// absolute path really does not create anything.
	outside := filepath.Join(t.TempDir(), "planted.exe")

	for _, hostile := range []string{
		"../portmaster.zip",
		"..\\portmaster.zip",
		"..\\..\\Windows\\System32\\evil.dll",
		"sub\\portmaster.zip",
		"sub/portmaster.zip",
		"\\portmaster.zip",
		"C:\\Windows\\System32\\evil.dll",
		outside,
		"portmaster.zip.",
		"portmaster.zip...",
		"portmaster.zip. .",
		"portmaster.zip ",
		"portmaster.zip:stream",
		"portmaster.zip::$DATA",
		"\\\\?\\C:\\Windows\\evil.exe",
		"\\\\server\\share\\evil.exe",
		"portmaster.exe",
		"assets.zip",
		"",
	} {
		t.Run(hostile, func(t *testing.T) {
			binDir, before := prepareBinDir(t)

			api := &hardeningAPI{tag: "v2.2.9-r3"}
			api.manifest = manifestWithTargets(t, api.tag, TargetPortmasterZip, hostile)

			_, result, err := api.installWith(t, binDir, "2.2.9")
			if err == nil {
				t.Fatalf("installer accepted the target name %q, result: %+v", hostile, result)
			}
			if !errors.Is(err, ErrInvalidManifest) {
				t.Fatalf("target name %q: error = %q, want ErrInvalidManifest", hostile, err)
			}

			assertUnchanged(t, binDir, before)
			assertNoStagingFiles(t, binDir)

			if _, statErr := os.Stat(outside); !errors.Is(statErr, os.ErrNotExist) {
				t.Fatalf("a file was created outside the binary directory: %s", outside)
			}
		})
	}
}

// TestHardeningCanonicalTargetRejectsHostileNames pins the whitelist matcher
// itself, so a future "convenience" relaxation is caught immediately.
func TestHardeningCanonicalTargetRejectsHostileNames(t *testing.T) {
	t.Parallel()

	for _, name := range []string{
		"",
		" ",
		".", "..", "...",
		"../portmaster.zip", "..\\portmaster.zip",
		"sub/portmaster.zip", "sub\\portmaster.zip",
		"C:\\Program Files\\Portmaster\\portmaster.zip",
		"\\\\?\\C:\\Program Files\\Portmaster\\portmaster.zip",
		"portmaster.zip.", "portmaster.zip..", "portmaster.zip:stream", "portmaster.zip::$DATA",
		"portmaster.zip/", "portmaster.zip\\",
		"portmaster.zip.ru-old", "portmaster.zip.ru-update",
		"portmaster.exe", "assets.zip", "portmaster-core.dll", "portmaster-core.exe.bak",
	} {
		if got, ok := CanonicalTarget(name); ok {
			t.Errorf("CanonicalTarget(%q) = %q, true; want rejected", name, got)
		}
		if IsAllowedTarget(name) {
			t.Errorf("IsAllowedTarget(%q) = true; want false", name)
		}
	}

	// Case and surrounding whitespace are the only tolerated variations, and the
	// canonical spelling is what gets written.
	for input, want := range map[string]string{
		"portmaster.zip":        TargetPortmasterZip,
		"PORTMASTER.ZIP":        TargetPortmasterZip,
		"PortMaster.Zip":        TargetPortmasterZip,
		" portmaster.zip\t":     TargetPortmasterZip,
		"portmaster-core.exe":   TargetPortmasterCore,
		"PORTMASTER-CORE.EXE":   TargetPortmasterCore,
		" Portmaster-Core.EXE ": TargetPortmasterCore,
	} {
		got, ok := CanonicalTarget(input)
		if !ok || got != want {
			t.Errorf("CanonicalTarget(%q) = %q, %t; want %q, true", input, got, ok, want)
		}
	}
}

// TestHardeningCaseVariantsInstallCanonicalNames proves that a manifest using a
// different spelling still ends up in exactly the two canonical files and does
// not create a second, differently cased copy.
func TestHardeningCaseVariantsInstallCanonicalNames(t *testing.T) {
	binDir, _ := prepareBinDir(t)

	api := &hardeningAPI{tag: "v2.2.9-r3"}
	api.manifest = manifestWithTargets(t, api.tag, "PORTMASTER.ZIP", " Portmaster-Core.EXE ")

	_, result, err := api.installWith(t, binDir, "2.2.9")
	if err != nil {
		t.Fatalf("install failed: %s", err)
	}
	if len(result.Files) != 2 {
		t.Fatalf("installed files = %d, want 2", len(result.Files))
	}

	assertFileContent(t, filepath.Join(binDir, TargetPortmasterZip), "new-zip")
	assertFileContent(t, filepath.Join(binDir, TargetPortmasterCore), "new-core")

	expected := map[string]bool{
		TargetPortmasterZip:   true,
		TargetPortmasterCore:  true,
		"portmaster.exe":      true,
		"assets.zip":          true,
		"portmaster-kext.sys": true,
		"uninstall.exe":       true,
		"notify.wav":          true,
	}
	for name := range snapshotFiles(t, binDir) {
		if !expected[name] {
			t.Errorf("unexpected file created in the binary directory: %q", name)
		}
	}
}

// TestHardeningInstallsWithBomManifest proves that the installer accepts a
// release manifest that starts with a UTF-8 byte order mark. Our publisher wrote
// exactly such files (PowerShell 5.1 "Set-Content -Encoding UTF8"), and Go's
// encoding/json rejects them, so every install failed with
// "invalid character 'ï' looking for beginning of value".
func TestHardeningInstallsWithBomManifest(t *testing.T) {
	binDir, _ := prepareBinDir(t)

	api := &hardeningAPI{tag: "v2.2.9-r3"}
	api.manifest = manifestWithTargets(t, api.tag, TargetPortmasterZip, TargetPortmasterCore)
	data, err := json.Marshal(api.manifest)
	if err != nil {
		t.Fatalf("failed to marshal the test manifest: %s", err)
	}
	api.manifestRaw = append([]byte{0xEF, 0xBB, 0xBF}, data...)

	_, result, err := api.installWith(t, binDir, "2.2.9")
	if err != nil {
		t.Fatalf("install with a BOM manifest failed: %s", err)
	}
	if len(result.Files) != 2 {
		t.Fatalf("installed files = %d, want 2", len(result.Files))
	}

	assertFileContent(t, filepath.Join(binDir, TargetPortmasterZip), "new-zip")
	assertFileContent(t, filepath.Join(binDir, TargetPortmasterCore), "new-core")
}

// --- 2. backup before replacement, rollback on a failed swap ---

// TestHardeningRollsBackFirstFileWhenSecondSwapFails blocks the swap of the
// second file and verifies that the first, already replaced file is restored.
func TestHardeningRollsBackFirstFileWhenSecondSwapFails(t *testing.T) {
	binDir, _ := prepareBinDir(t)

	// The swap first removes <target>.ru-old and then renames the target onto it.
	// A non-empty directory at that path makes both steps fail, which is exactly
	// the "file is locked" situation the rollback exists for.
	blocked := filepath.Join(binDir, TargetPortmasterCore+oldSuffix)
	if err := os.MkdirAll(filepath.Join(blocked, "keep"), 0o755); err != nil {
		t.Fatalf("failed to prepare the blocked swap: %s", err)
	}

	api := &hardeningAPI{tag: "v2.2.9-r3"}
	cfg, result, err := api.installWith(t, binDir, "2.2.9")
	if err == nil {
		t.Fatalf("install succeeded although the second swap must fail: %+v", result)
	}

	// The first file must be back to its previous content.
	assertFileContent(t, filepath.Join(binDir, TargetPortmasterZip), "old-zip")
	assertFileContent(t, filepath.Join(binDir, TargetPortmasterCore), "old-core")

	// And a byte identical copy of both previous files must exist in the backup.
	backupDir := filepath.Join(cfg.BackupDir, "2.2.9")
	assertFileContent(t, filepath.Join(backupDir, TargetPortmasterZip), "old-zip")
	assertFileContent(t, filepath.Join(backupDir, TargetPortmasterCore), "old-core")

	assertNoStagingFiles(t, binDir)
}

// TestHardeningBackupFailureLeavesBinDirUntouched makes the backup of the second
// file fail and proves that the first file was not replaced: the backup phase
// runs completely before any file is swapped.
func TestHardeningBackupFailureLeavesBinDirUntouched(t *testing.T) {
	binDir, before := prepareBinDir(t)

	cfg := testConfig(&http.Client{Transport: &fakeRoundTripper{handler: http.NotFoundHandler()}}, binDir)
	// A directory at the backup path of the second file makes the copy fail.
	blockedBackup := filepath.Join(cfg.BackupDir, "2.2.9", TargetPortmasterCore)
	if err := os.MkdirAll(filepath.Join(blockedBackup, "keep"), 0o755); err != nil {
		t.Fatalf("failed to prepare the blocked backup: %s", err)
	}

	api := &hardeningAPI{tag: "v2.2.9-r3"}
	_, result, err := api.installWith(t, binDir, "2.2.9")
	if err == nil {
		t.Fatalf("install succeeded although the backup must fail: %+v", result)
	}

	assertUnchanged(t, binDir, before)
	assertNoStagingFiles(t, binDir)
}

// TestHardeningEveryReplacedFileIsBackedUp verifies the promise "nothing is
// replaced before it was backed up" against the whole directory.
func TestHardeningEveryReplacedFileIsBackedUp(t *testing.T) {
	binDir, before := prepareBinDir(t)

	api := &hardeningAPI{tag: "v2.2.9-r3"}
	cfg, result, err := api.installWith(t, binDir, "2.2.9")
	if err != nil {
		t.Fatalf("install failed: %s", err)
	}

	after := snapshotFiles(t, binDir)
	changed := 0
	for name, oldContent := range before {
		if after[name] == oldContent {
			continue
		}
		changed++

		backup := filepath.Join(cfg.BackupDir, "2.2.9", name)
		assertFileContent(t, backup, oldContent)
	}
	if changed != 2 {
		t.Errorf("changed files = %d, want 2 (only the whitelisted files)", changed)
	}
	if len(result.Files) != 2 {
		t.Errorf("result.Files = %d entries, want 2", len(result.Files))
	}
	for _, file := range result.Files {
		if file.BackupPath == "" {
			t.Errorf("no backup path reported for %q", file.Name)
		}
	}
	assertNoStagingFiles(t, binDir)
}

// --- 3. no downgrade, no silent repeat ---

// TestHardeningRefusesDowngradeAndSameVersion covers the version gate.
func TestHardeningRefusesDowngradeAndSameVersion(t *testing.T) {
	for _, tc := range []struct {
		name    string
		current string
	}{
		{name: "newer than the release", current: "2.2.10"},
		{name: "newer revision than the release", current: "2.2.9-r4"},
		{name: "same version", current: "2.2.9-r3"},
		{name: "same version, same revision", current: "2.2.9-r3"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			binDir, before := prepareBinDir(t)

			api := &hardeningAPI{tag: "v2.2.9-r3"}
			_, result, err := api.installWith(t, binDir, tc.current)
			if err == nil {
				t.Fatalf("install accepted %q as an update: %+v", tc.current, result)
			}
			if !errors.Is(err, ErrNothingToInstall) {
				t.Fatalf("error = %q, want ErrNothingToInstall", err)
			}

			assertUnchanged(t, binDir, before)
			assertNoStagingFiles(t, binDir)

			// Only the release lookup may have happened, no artifact download.
			if api.requests > 1 {
				t.Errorf("requests = %d, want at most 1 (the release lookup)", api.requests)
			}
		})
	}
}

// TestHardeningRefusesPinnedOlderTag proves that the "tag" pin cannot be used to
// install a release other than the latest one.
func TestHardeningRefusesPinnedOlderTag(t *testing.T) {
	binDir, before := prepareBinDir(t)

	api := &hardeningAPI{tag: "v2.2.9-r3"}
	cfg := testConfig(api.client(t), binDir)
	cfg.CurrentVersion = "2.2.9"
	configureTest(t, cfg)

	if _, err := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true, Tag: "v2.2.9-r2"}); err == nil {
		t.Fatal("install accepted a pin to another release")
	}
	assertUnchanged(t, binDir, before)
	if api.requests > 1 {
		t.Errorf("requests = %d, want at most 1", api.requests)
	}
}

// TestHardeningRefusesWithoutConfirmation proves that nothing happens without the
// explicit confirmation, and that no network request is made.
func TestHardeningRefusesWithoutConfirmation(t *testing.T) {
	binDir, before := prepareBinDir(t)

	api := &hardeningAPI{tag: "v2.2.9-r3"}
	cfg := testConfig(api.client(t), binDir)
	cfg.CurrentVersion = "2.2.9"
	configureTest(t, cfg)

	for _, opts := range []InstallOptions{
		{},
		{Tag: "v2.2.9-r3"},
	} {
		if _, err := Install(context.Background(), ChannelCommunity, opts); !errors.Is(err, ErrConfirmationRequired) {
			t.Fatalf("Install(%+v) error = %v, want ErrConfirmationRequired", opts, err)
		}
	}

	if api.requests != 0 {
		t.Errorf("requests = %d, want 0", api.requests)
	}
	assertUnchanged(t, binDir, before)
}

// --- 4. manifest validation ---

// TestHardeningRefusesBrokenOrMissingManifest covers the manifest layer.
func TestHardeningRefusesBrokenOrMissingManifest(t *testing.T) {
	hugeManifest := []byte(strings.Repeat(" ", maxManifestSize+10))
	truncated := "{\"Version\": \"2.2.9-r3\", \"RusManifest\": {"

	for _, tc := range []struct {
		name    string
		prepare func(api *hardeningAPI)
	}{
		{
			name:    "no manifest asset in the release",
			prepare: func(api *hardeningAPI) { api.noManifest = true },
		},
		{
			name:    "manifest download fails",
			prepare: func(api *hardeningAPI) { api.manifestStatus = http.StatusNotFound },
		},
		{
			name:    "manifest is not json",
			prepare: func(api *hardeningAPI) { api.manifestRaw = []byte("this is not a manifest") },
		},
		{
			name:    "manifest is truncated",
			prepare: func(api *hardeningAPI) { api.manifestRaw = []byte(truncated) },
		},
		{
			name: "manifest is deeply nested",
			prepare: func(api *hardeningAPI) {
				api.manifestRaw = []byte(strings.Repeat("[", 100000))
			},
		},
		{
			name:    "manifest is huge",
			prepare: func(api *hardeningAPI) { api.manifestRaw = hugeManifest },
		},
		{
			name: "manifest of another release",
			prepare: func(api *hardeningAPI) {
				api.manifest = buildManifest(t, "2.2.8-r1", "v2.2.9-r3", "new-zip", "new-core", true, true)
				api.manifest.Version = "2.2.8-r1"
			},
		},
		{
			name: "manifest tag of another release",
			prepare: func(api *hardeningAPI) {
				api.manifest = buildManifest(t, "2.2.9-r3", "v2.2.9-r3", "new-zip", "new-core", true, true)
				api.manifest.RusManifest.Tag = "v2.2.8-r1"
			},
		},
		{
			name: "manifest schema too new",
			prepare: func(api *hardeningAPI) {
				api.manifest = buildManifest(t, "2.2.9-r3", "v2.2.9-r3", "new-zip", "new-core", true, true)
				api.manifest.RusManifest.ManifestVersion = MaxManifestVersion + 1
			},
		},
		{
			name: "artifact url of a foreign host",
			prepare: func(api *hardeningAPI) {
				api.manifest = buildManifest(t, "2.2.9-r3", "v2.2.9-r3", "new-zip", "new-core", true, true)
				api.manifest.RusManifest.Artifacts[1].URLs = []string{"https://evil.example.com/portmaster-core.exe"}
				api.manifest.Artifacts[1].URLs = []string{"https://evil.example.com/portmaster-core.exe"}
			},
		},
		{
			name: "artifact url over plain http",
			prepare: func(api *hardeningAPI) {
				api.manifest = buildManifest(t, "2.2.9-r3", "v2.2.9-r3", "new-zip", "new-core", true, true)
				api.manifest.RusManifest.Artifacts[1].URLs = []string{"http://github.com/portmaster-core.exe"}
				api.manifest.Artifacts[1].URLs = []string{"http://github.com/portmaster-core.exe"}
			},
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			binDir, before := prepareBinDir(t)

			api := &hardeningAPI{tag: "v2.2.9-r3"}
			tc.prepare(api)

			_, result, err := api.installWith(t, binDir, "2.2.9")
			if err == nil {
				t.Fatalf("install accepted a broken manifest: %+v", result)
			}

			verifiable := errors.Is(err, ErrInvalidManifest) || errors.Is(err, ErrInvalidDownloadURL) ||
				strings.Contains(err.Error(), "limit") || strings.Contains(err.Error(), "manifest")
			if !verifiable {
				t.Errorf("error = %q, want a manifest, url or limit error", err)
			}

			assertUnchanged(t, binDir, before)
			assertNoStagingFiles(t, binDir)
		})
	}
}

// TestHardeningRefusesChecksumMismatch proves that the SHA-256 of the manifest is
// enforced for both files: a valid name with substituted content is refused.
func TestHardeningRefusesChecksumMismatch(t *testing.T) {
	for _, tc := range []struct {
		name    string
		prepare func(api *hardeningAPI)
	}{
		{
			name:    "zip content substituted",
			prepare: func(api *hardeningAPI) { api.zipData = "tampered-zip" },
		},
		{
			name:    "core content substituted",
			prepare: func(api *hardeningAPI) { api.coreData = "tampered-core" },
		},
		{
			name: "contents swapped",
			prepare: func(api *hardeningAPI) {
				api.zipData = "new-core"
				api.coreData = "new-zip"
			},
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			binDir, before := prepareBinDir(t)

			// The manifest announces the checksums of the original payloads.
			api := &hardeningAPI{
				tag:      "v2.2.9-r3",
				zipSHA:   sha256Hex("new-zip"),
				coreSHA:  sha256Hex("new-core"),
				zipData:  "new-zip",
				coreData: "new-core",
			}
			tc.prepare(api)

			_, _, err := api.installWith(t, binDir, "2.2.9")
			if err == nil {
				t.Fatal("install accepted content that does not match the manifest checksum")
			}
			if !strings.Contains(err.Error(), "verification") && !strings.Contains(err.Error(), "size") {
				t.Errorf("error = %q, want a verification error", err)
			}

			assertUnchanged(t, binDir, before)
			assertNoStagingFiles(t, binDir)
		})
	}
}

// --- 5. limits and timeouts ---

// TestHardeningDownloadLimitsAndTimeouts proves that neither a document nor an
// artifact can be read into memory without a bound and that a hanging server
// cannot block the installer forever.
func TestHardeningDownloadLimitsAndTimeouts(t *testing.T) {
	t.Run("artifact above the limit is refused", func(t *testing.T) {
		api := &hardeningAPI{tag: "v2.2.9-r3", zipData: strings.Repeat("A", 64)}
		cfg := testConfig(api.client(t), t.TempDir())

		target := filepath.Join(t.TempDir(), "artifact.bin")
		err := downloadFile(context.Background(), cfg, InstallFile{
			Name: TargetPortmasterZip,
			URLs: []string{testReleaseBase + "/v2.2.9-r3/portmaster.zip"},
		}, target, 16)
		if err == nil {
			t.Fatal("downloadFile accepted a body above the limit")
		}
		if info, statErr := os.Stat(target); statErr == nil && info.Size() > 17 {
			t.Errorf("partial file is %d bytes, want at most the limit + 1", info.Size())
		}
	})

	t.Run("announced content length above the limit is refused", func(t *testing.T) {
		api := &hardeningAPI{tag: "v2.2.9-r3", hugeContentLength: true}
		cfg := testConfig(api.client(t), t.TempDir())

		target := filepath.Join(t.TempDir(), "artifact.bin")
		if err := downloadFile(context.Background(), cfg, InstallFile{
			Name: TargetPortmasterZip,
			URLs: []string{testReleaseBase + "/v2.2.9-r3/portmaster.zip"},
		}, target, maxArtifactSize); err == nil {
			t.Fatal("downloadFile ignored the announced content length")
		}
	})

	t.Run("document above the limit is refused", func(t *testing.T) {
		api := &hardeningAPI{tag: "v2.2.9-r3", zipData: strings.Repeat("A", 64)}
		cfg := testConfig(api.client(t), t.TempDir())

		if _, err := getLimited(context.Background(), cfg, testReleaseBase+"/v2.2.9-r3/portmaster.zip", 16, true); err == nil {
			t.Fatal("getLimited accepted a document above the limit")
		}
	})

	t.Run("huge release document", func(t *testing.T) {
		binDir, before := prepareBinDir(t)
		api := &hardeningAPI{tag: "v2.2.9-r3", releaseRaw: []byte(strings.Repeat("x", maxAPIResponseSize+10))}

		if _, _, err := api.installWith(t, binDir, "2.2.9"); err == nil {
			t.Fatal("install accepted an oversized release document")
		}
		assertUnchanged(t, binDir, before)
	})

	t.Run("slow server", func(t *testing.T) {
		cfg := testConfig(&http.Client{Transport: blockingTransport{delay: 500 * time.Millisecond}}, t.TempDir())

		ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
		defer cancel()

		target := filepath.Join(t.TempDir(), "artifact.bin")
		start := time.Now()
		if err := downloadFile(ctx, cfg, InstallFile{
			Name: TargetPortmasterZip,
			URLs: []string{testReleaseBase + "/v2.2.9-r3/portmaster.zip"},
		}, target, maxArtifactSize); err == nil {
			t.Fatal("downloadFile succeeded although the context expired")
		}
		if elapsed := time.Since(start); elapsed > 2*time.Second {
			t.Errorf("download took %s, the timeout did not cut it off", elapsed)
		}
	})

	t.Run("install operation timeout", func(t *testing.T) {
		binDir, before := prepareBinDir(t)

		api := &hardeningAPI{tag: "v2.2.9-r3"}
		cfg := testConfig(&http.Client{Transport: blockingTransport{delay: time.Minute}}, binDir)
		cfg.CurrentVersion = "2.2.9"
		cfg.Timeout = 50 * time.Millisecond
		configureTest(t, cfg)
		_ = api

		start := time.Now()
		if _, err := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true}); err == nil {
			t.Fatal("Install succeeded although the operation timeout expired")
		}
		if elapsed := time.Since(start); elapsed > 2*time.Second {
			t.Errorf("install took %s, the operation timeout did not cut it off", elapsed)
		}
		assertUnchanged(t, binDir, before)
	})
}

// --- 6. the channel gate ---

// TestHardeningChannelGateIsCompletelySilent proves that nothing reaches the
// network and nothing is written unless the channel is exactly "community".
func TestHardeningChannelGateIsCompletelySilent(t *testing.T) {
	for _, channel := range []string{
		ChannelOfficial,
		ChannelOff,
		"",
		"Community",
		" community",
		"community ",
		"stable",
	} {
		binDir, before := prepareBinDir(t)

		api := &hardeningAPI{tag: "v2.2.9-r3"}
		cfg := testConfig(api.client(t), binDir)
		cfg.CurrentVersion = "2.2.9"
		configureTest(t, cfg)

		if _, err := Check(context.Background(), channel); !errors.Is(err, ErrNotCommunityChannel) {
			t.Errorf("Check(%q) error = %v, want ErrNotCommunityChannel", channel, err)
		}
		status, err := CurrentStatus(channel)
		if !errors.Is(err, ErrNotCommunityChannel) || status != nil {
			t.Errorf("CurrentStatus(%q) = %+v, %v; want nil, ErrNotCommunityChannel", channel, status, err)
		}
		if _, err := Install(context.Background(), channel, InstallOptions{Confirm: true}); !errors.Is(err, ErrNotCommunityChannel) {
			t.Errorf("Install(%q) error = %v, want ErrNotCommunityChannel", channel, err)
		}

		if api.requests != 0 {
			t.Errorf("channel %q: requests = %d, want 0", channel, api.requests)
		}
		assertUnchanged(t, binDir, before)
	}
}

// --- 7. no system wide side effects in the package ---

// TestHardeningPackageHasNoSystemWideCalls pins requirement 7 of the review: the
// package may only create, rename and remove the whitelisted files and its own
// staging files. Any process execution or recursive deletion has to fail here.
func TestHardeningPackageHasNoSystemWideCalls(t *testing.T) {
	t.Parallel()

	forbidden := []string{
		"exec.Command", "os.StartProcess", "os/exec",
		"os.RemoveAll", "filepath.Walk", "filepath.WalkDir",
		"syscall.", "golang.org/x/sys",
		"os.Chmod", "os.Chown", "os.Symlink",
		"plugin.Open",
	}

	entries, err := os.ReadDir(".")
	if err != nil {
		t.Fatalf("failed to read the package directory: %s", err)
	}
	scanned := 0
	for _, entry := range entries {
		name := entry.Name()
		if entry.IsDir() || !strings.HasSuffix(name, ".go") || strings.HasSuffix(name, "_test.go") {
			continue
		}
		if name == "hardening_test.go" {
			continue
		}
		scanned++

		data, err := os.ReadFile(name)
		if err != nil {
			t.Fatalf("failed to read %s: %s", name, err)
		}
		source := string(data)
		for _, pattern := range forbidden {
			if strings.Contains(source, pattern) {
				t.Errorf("%s contains the forbidden call %q", name, pattern)
			}
		}
	}
	if scanned == 0 {
		t.Fatal("no source files were scanned")
	}

	// The OS calls of the installation guard live in the installlock subpackage.
	// Scanning it here keeps the boundary honest instead of only moving the code
	// out of sight of this test.
	assertInstallLockBoundary(t)

	// Every removal has to stay inside the binary directory and may only touch a
	// staging, backup or renamed-away path built from a whitelisted name.
	data, err := os.ReadFile("install.go")
	if err != nil {
		t.Fatalf("failed to read install.go: %s", err)
	}
	for _, line := range strings.Split(string(data), "\n") {
		if !strings.Contains(line, "os.Remove(") {
			continue
		}
		if !strings.Contains(line, "Path") && !strings.Contains(line, "path") {
			t.Errorf("unexpected removal target in install.go: %s", strings.TrimSpace(line))
		}
	}
}

// stripLineComments removes //-comments and blank lines, so that a scan looks at
// code and not at the prose that describes it.
func stripLineComments(source string) string {
	lines := strings.Split(source, "\n")
	kept := make([]string, 0, len(lines))
	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || strings.HasPrefix(trimmed, "//") {
			continue
		}
		kept = append(kept, line)
	}

	return strings.Join(kept, "\n")
}

// assertInstallLockBoundary pins the OS boundary of the installation guard: the
// installlock subpackage may reach the kernel, but only through platform files
// with build constraints, so the Windows and the Unix side never compile on the
// same platform. Everything that would have a system wide effect stays
// forbidden there as well.
func assertInstallLockBoundary(t *testing.T) {
	t.Helper()

	forbidden := []string{
		"exec.Command", "os.StartProcess", "os/exec",
		"os.RemoveAll", "filepath.Walk", "filepath.WalkDir",
		"os.Chmod", "os.Chown", "os.Symlink",
		"plugin.Open",
	}

	const dir = "installlock"

	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatalf("failed to read the %s package: %s", dir, err)
	}

	scanned := 0
	for _, entry := range entries {
		name := entry.Name()
		if entry.IsDir() || !strings.HasSuffix(name, ".go") || strings.HasSuffix(name, "_test.go") {
			continue
		}
		scanned++

		data, err := os.ReadFile(filepath.Join(dir, name))
		if err != nil {
			t.Fatalf("failed to read %s/%s: %s", dir, name, err)
		}
		source := string(data)
		// Comments are prose: the package documentation names the imports and the
		// calls it deliberately keeps out of the parent package, so only code counts.
		code := stripLineComments(source)

		for _, pattern := range forbidden {
			if strings.Contains(code, pattern) {
				t.Errorf("%s/%s contains the forbidden call %q", dir, name, pattern)
			}
		}

		// Only a source file with a build constraint may use the operating system,
		// and the two platforms must stay apart.
		windowsSys := strings.Contains(code, "\"golang.org/x/sys/windows\"")
		unixSys := strings.Contains(code, "\"syscall\"") || strings.Contains(code, "\"golang.org/x/sys/unix\"")
		if !windowsSys && !unixSys {
			continue
		}
		if !strings.Contains(source, "//go:build") {
			t.Errorf("%s/%s uses the operating system without a build constraint", dir, name)
		}
		if windowsSys && !strings.Contains(source, "//go:build windows") {
			t.Errorf("%s/%s imports golang.org/x/sys/windows outside the windows build", dir, name)
		}
		if unixSys && !strings.Contains(source, "//go:build !windows") {
			t.Errorf("%s/%s imports the Unix system call package outside the !windows build", dir, name)
		}
	}

	if scanned == 0 {
		t.Fatal("no source files were scanned in the installlock package")
	}
}

// --- 8. robustness against stale state ---

// TestHardeningStaleStagingFilesDoNotBreakInstall covers a crashed earlier run:
// stale staging and renamed-away files must not block or corrupt the next run.
func TestHardeningStaleStagingFilesDoNotBreakInstall(t *testing.T) {
	binDir, _ := prepareBinDir(t)

	writeFile(t, filepath.Join(binDir, TargetPortmasterZip+stagedSuffix), "stale-download")
	writeFile(t, filepath.Join(binDir, TargetPortmasterCore+stagedSuffix), "stale-download")
	writeFile(t, filepath.Join(binDir, TargetPortmasterZip+oldSuffix), "stale-old")
	writeFile(t, filepath.Join(binDir, TargetPortmasterCore+oldSuffix), "stale-old")

	api := &hardeningAPI{tag: "v2.2.9-r3"}
	if _, _, err := api.installWith(t, binDir, "2.2.9"); err != nil {
		t.Fatalf("install failed with stale staging files: %s", err)
	}

	assertFileContent(t, filepath.Join(binDir, TargetPortmasterZip), "new-zip")
	assertFileContent(t, filepath.Join(binDir, TargetPortmasterCore), "new-core")
	assertFileContent(t, filepath.Join(binDir, "portmaster.exe"), "keep-ui")
	assertNoStagingFiles(t, binDir)
}

// --- 9. the backup of the replaced version must not be destroyed ---

// TestHardeningDoesNotOverwriteExistingBackupSnapshot reproduces a second
// installation of the same release while the previous version is still running
// (a failed core restart, a crash between the two swaps, a retry after a locked
// file). The backup directory is named after the running version, so the second
// run used to overwrite the only copy of that version with the already updated
// file - and then deleted the renamed-away original, leaving no way back.
func TestHardeningDoesNotOverwriteExistingBackupSnapshot(t *testing.T) {
	binDir, _ := prepareBinDir(t)

	cfg := testConfig(&http.Client{Transport: &fakeRoundTripper{handler: http.NotFoundHandler()}}, binDir)

	// State after the first successful run: the new files are in place and the
	// backup of the version that was replaced sits in the version directory.
	writeFile(t, filepath.Join(binDir, TargetPortmasterZip), "new-zip")
	writeFile(t, filepath.Join(binDir, TargetPortmasterCore), "new-core")

	snapshotDir := filepath.Join(cfg.BackupDir, "2.2.9")
	if err := os.MkdirAll(snapshotDir, 0o755); err != nil {
		t.Fatalf("failed to create the backup directory: %s", err)
	}
	writeFile(t, filepath.Join(snapshotDir, TargetPortmasterZip), "pristine-r2-zip")
	writeFile(t, filepath.Join(snapshotDir, TargetPortmasterCore), "pristine-r2-core")

	api := &hardeningAPI{tag: "v2.2.9-r3"}
	if _, _, err := api.installWith(t, binDir, "2.2.9"); err != nil {
		t.Fatalf("install failed: %s", err)
	}

	// The documented manual rollback copies exactly these files back.
	assertFileContent(t, filepath.Join(snapshotDir, TargetPortmasterZip), "pristine-r2-zip")
	assertFileContent(t, filepath.Join(snapshotDir, TargetPortmasterCore), "pristine-r2-core")

	// The new files are installed and the renamed-away originals are gone.
	assertFileContent(t, filepath.Join(binDir, TargetPortmasterZip), "new-zip")
	assertFileContent(t, filepath.Join(binDir, TargetPortmasterCore), "new-core")
	assertNoStagingFiles(t, binDir)
}
