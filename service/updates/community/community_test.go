package community

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// testManifestFixture is a manifest in the exact shape that
// scripts/publish-release.ps1 writes it: the upstream index style fields plus
// the RUS block with install paths.
const testManifestFixture = `{
  "Name": "Portmaster RUS",
  "Version": "2.2.9-r3",
  "Published": "2026-12-01T10:00:00Z",
  "Artifacts": [
    {
      "Filename": "portmaster.zip",
      "SHA256": "744807da00000000000000000000000000000000000000000000000000000000",
      "URLs": ["https://github.com/CoreForgeLabs/Portmaster_RUS/releases/download/v2.2.9-r3/portmaster-ru-2.2.9.zip"],
      "Platform": "windows_amd64",
      "Unpack": "zip",
      "Version": "2.2.9-r3"
    },
    {
      "Filename": "portmaster-core.exe",
      "SHA256": "fef69ccc00000000000000000000000000000000000000000000000000000000",
      "URLs": ["https://github.com/CoreForgeLabs/Portmaster_RUS/releases/download/v2.2.9-r3/portmaster-core-2.2.9-ru.exe"],
      "Platform": "windows_amd64",
      "Version": "2.2.9-r3"
    }
  ],
  "RusManifest": {
    "manifestVersion": 1,
    "channel": "stable",
    "tag": "v2.2.9-r3",
    "revision": 3,
    "upstream": {"tag": "v2.2.9", "version": "2.2.9"},
    "releaseUrl": "https://github.com/CoreForgeLabs/Portmaster_RUS/releases/tag/v2.2.9-r3",
    "requires": {"portmaster": "2.2.9", "kext": "2.1.2.0"},
    "artifacts": [
      {
        "filename": "portmaster-ru-2.2.9.zip",
        "sha256": "744807da00000000000000000000000000000000000000000000000000000000",
        "size": 1976293,
        "platform": "windows_amd64",
        "unpack": "zip",
        "installPath": "portmaster.zip",
        "urls": ["https://github.com/CoreForgeLabs/Portmaster_RUS/releases/download/v2.2.9-r3/portmaster-ru-2.2.9.zip"]
      },
      {
        "filename": "portmaster-core-2.2.9-ru.exe",
        "sha256": "fef69ccc00000000000000000000000000000000000000000000000000000000",
        "size": 43684352,
        "platform": "windows_amd64",
        "unpack": "",
        "installPath": "portmaster-core.exe",
        "urls": ["https://github.com/CoreForgeLabs/Portmaster_RUS/releases/download/v2.2.9-r3/portmaster-core-2.2.9-ru.exe"]
      }
    ]
  }
}`

func sha256Hex(data string) string {
	sum := sha256.Sum256([]byte(data))
	return hex.EncodeToString(sum[:])
}

// upstreamVersion returns the upstream version of a release tag: the tag without
// the "v" prefix and without the RUS revision ("v2.2.9-r11" -> "2.2.9").
//
// scripts/publish-release.ps1 names the manifest asset after this version, not
// after the tag, so the test fixtures have to do the same - naming the asset
// after the tag hid the fact that the installer could not find it.
func upstreamVersion(tag string) string {
	if version, err := ParseVersion(tag); err == nil && version.Number != nil {
		return version.Number.String()
	}
	return strings.TrimPrefix(tag, "v")
}

// revisionOf returns the RUS revision of a release tag, zero if there is none.
func revisionOf(tag string) int {
	if version, err := ParseVersion(tag); err == nil {
		return version.Revision
	}
	return 0
}

// Tests that use configureTest must not call t.Parallel(): the configuration
// and the cached status of the package are global, and two concurrent tests
// would otherwise run Install() with the HTTP client of the other test.
func configureTest(t *testing.T, cfg Config) {
	t.Helper()

	previous := CurrentConfig()
	if err := Configure(cfg); err != nil {
		t.Fatalf("failed to configure: %s", err)
	}
	t.Cleanup(func() {
		if err := Configure(previous); err != nil {
			t.Fatalf("failed to restore configuration: %s", err)
		}
	})

	// Isolate the cached status between test cases.
	statusLock.Lock()
	lastStatus = nil
	statusLock.Unlock()
}

func TestParseVersion(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct {
		input    string
		expected string
		revision int
	}{
		{input: "v2.2.9", expected: "2.2.9", revision: 0},
		{input: "2.2.9", expected: "2.2.9", revision: 0},
		{input: "v2.2.9-r1", expected: "2.2.9-r1", revision: 1},
		{input: "v2.2.9-r12", expected: "2.2.9-r12", revision: 12},
		{input: "2.2.9.1", expected: "2.2.9.1", revision: 0},
		{input: "  v2.10.0-r2  ", expected: "2.10.0-r2", revision: 2},
	} {
		version, err := ParseVersion(tc.input)
		if err != nil {
			t.Fatalf("ParseVersion(%q) failed: %s", tc.input, err)
		}
		if version.String() != tc.expected {
			t.Errorf("ParseVersion(%q) = %q, want %q", tc.input, version.String(), tc.expected)
		}
		if version.Revision != tc.revision {
			t.Errorf("ParseVersion(%q) revision = %d, want %d", tc.input, version.Revision, tc.revision)
		}
	}
}

func TestParseVersionRejectsForeignTags(t *testing.T) {
	t.Parallel()

	for _, input := range []string{
		"",
		"dev build",
		"nightly",
		"v2.2.9-hotfix1",
		"v2.2.9-beta.1",
		"release-2.2.9",
		"v2.2",
		"2.2.9-r",
	} {
		if _, err := ParseVersion(input); err == nil {
			t.Errorf("ParseVersion(%q) did not fail, want an error", input)
		} else if !errors.Is(err, ErrInvalidVersion) {
			t.Errorf("ParseVersion(%q) returned %q, want ErrInvalidVersion", input, err)
		}
	}
}

func TestCompareVersions(t *testing.T) {
	t.Parallel()

	parse := func(t *testing.T, input string) Version {
		t.Helper()
		version, err := ParseVersion(input)
		if err != nil {
			t.Fatalf("ParseVersion(%q) failed: %s", input, err)
		}
		return version
	}

	for _, tc := range []struct {
		a, b string
		want int
	}{
		// Same upstream version, higher revision wins.
		{a: "v2.2.9-r2", b: "v2.2.9-r1", want: 1},
		{a: "v2.2.9-r1", b: "v2.2.9-r2", want: -1},
		{a: "v2.2.9-r2", b: "v2.2.9-r2", want: 0},
		// A revision is newer than the plain upstream version.
		{a: "v2.2.9-r1", b: "v2.2.9", want: 1},
		{a: "v2.2.9", b: "v2.2.9-r1", want: -1},
		// Upstream versions.
		{a: "v2.2.10", b: "v2.2.9", want: 1},
		{a: "v2.2.8", b: "v2.2.9", want: -1},
		{a: "v3.0.0", b: "v2.99.99-r9", want: 1},
		// Four segment versions, as used by the upstream index.
		{a: "v2.2.9.1", b: "v2.2.9", want: 1},
		{a: "v2.2.9.1", b: "v2.2.9.2", want: -1},
		// The revision is only compared within the same upstream version.
		{a: "v2.2.10-r1", b: "v2.2.9-r9", want: 1},
	} {
		got := parse(t, tc.a).Compare(parse(t, tc.b))
		if got != tc.want {
			t.Errorf("%q.Compare(%q) = %d, want %d", tc.a, tc.b, got, tc.want)
		}
		if isNewer := parse(t, tc.a).IsNewerThan(parse(t, tc.b)); isNewer != (tc.want > 0) {
			t.Errorf("IsNewerThan(%q, %q) = %t, want %t", tc.a, tc.b, isNewer, tc.want > 0)
		}
	}
}

func TestCanonicalTarget(t *testing.T) {
	t.Parallel()

	for _, tc := range []struct {
		name  string
		want  string
		valid bool
	}{
		{name: "portmaster.zip", want: TargetPortmasterZip, valid: true},
		{name: "portmaster-core.exe", want: TargetPortmasterCore, valid: true},
		{name: "PORTMASTER.ZIP", want: TargetPortmasterZip, valid: true},
		{name: " Portmaster-Core.exe ", want: TargetPortmasterCore, valid: true},

		// Nothing else may ever be written.
		{name: "portmaster.exe"},
		{name: "assets.zip"},
		{name: "portmaster-kext.sys"},
		{name: "uninstall.exe"},
		{name: "portmaster-core.dll"},
		{name: ""},
		{name: "."},
		{name: ".."},
		{name: "../portmaster.zip"},
		{name: "..\\portmaster.zip"},
		{name: "sub/portmaster.zip"},
		{name: "sub\\portmaster.zip"},
		{name: "C:\\Program Files\\Portmaster\\portmaster.zip"},
		{name: "portmaster.zip.stream"},
	} {
		got, ok := CanonicalTarget(tc.name)
		if ok != tc.valid {
			t.Errorf("CanonicalTarget(%q) valid = %t, want %t", tc.name, ok, tc.valid)
		}
		if got != tc.want {
			t.Errorf("CanonicalTarget(%q) = %q, want %q", tc.name, got, tc.want)
		}
		if IsAllowedTarget(tc.name) != tc.valid {
			t.Errorf("IsAllowedTarget(%q) = %t, want %t", tc.name, !tc.valid, tc.valid)
		}
	}
}

func TestParseManifest(t *testing.T) {
	t.Parallel()

	manifest, err := ParseManifest([]byte(testManifestFixture))
	if err != nil {
		t.Fatalf("ParseManifest failed: %s", err)
	}

	if manifest.Version != "2.2.9-r3" {
		t.Errorf("version = %q, want %q", manifest.Version, "2.2.9-r3")
	}
	if manifest.RusManifest.Tag != "v2.2.9-r3" {
		t.Errorf("tag = %q, want %q", manifest.RusManifest.Tag, "v2.2.9-r3")
	}
	if manifest.RusManifest.Revision != 3 {
		t.Errorf("revision = %d, want 3", manifest.RusManifest.Revision)
	}
	if len(manifest.Artifacts) != 2 {
		t.Fatalf("index artifacts = %d, want 2", len(manifest.Artifacts))
	}
	if len(manifest.RusManifest.Artifacts) != 2 {
		t.Fatalf("rus artifacts = %d, want 2", len(manifest.RusManifest.Artifacts))
	}
	if manifest.RusManifest.Artifacts[1].InstallPath != "portmaster-core.exe" {
		t.Errorf(
			"install path = %q, want %q",
			manifest.RusManifest.Artifacts[1].InstallPath, "portmaster-core.exe",
		)
	}

	// The fixture has to survive a round trip, as it is produced by our tooling.
	if _, err := json.Marshal(manifest); err != nil {
		t.Fatalf("failed to marshal manifest: %s", err)
	}
}

func TestParseManifestRejectsBrokenData(t *testing.T) {
	t.Parallel()

	for _, input := range []string{
		"",
		"{",
		"{\"Name\": \"Portmaster RUS\"}",
		"{\"Version\": \"2.2.9-r3\", \"RusManifest\": {\"manifestVersion\": 99}}",
	} {
		if _, err := ParseManifest([]byte(input)); err == nil {
			t.Errorf("ParseManifest(%q) did not fail, want an error", input)
		} else if !errors.Is(err, ErrInvalidManifest) {
			t.Errorf("ParseManifest(%q) returned %q, want ErrInvalidManifest", input, err)
		}
	}
}

func TestParseManifestAcceptsByteOrderMark(t *testing.T) {
	t.Parallel()

	// PowerShell 5.1 пишет UTF-8 с меткой BOM, а encoding/json на ней падает
	// ("invalid character 'ï' looking for beginning of value"). Так выглядели все
	// манифесты, которые публиковал наш публикатор, - установка обновления упиралась
	// в нечитаемый манифест. BOM не должен ломать разбор.
	withBOM := append([]byte{0xEF, 0xBB, 0xBF}, []byte(testManifestFixture)...)

	manifest, err := ParseManifest(withBOM)
	if err != nil {
		t.Fatalf("ParseManifest with BOM failed: %s", err)
	}
	if manifest.Version != "2.2.9-r3" {
		t.Errorf("Version = %q, want %q", manifest.Version, "2.2.9-r3")
	}
	if manifest.RusManifest.Revision != 3 {
		t.Errorf("revision = %d, want 3", manifest.RusManifest.Revision)
	}
	if _, err := manifest.InstallPlan(DefaultAllowedHosts); err != nil {
		t.Errorf("InstallPlan(%q) with BOM manifest failed: %s", "BOM", err)
	}
}

func TestInstallPlanFiltersWhitelist(t *testing.T) {
	t.Parallel()

	manifest := buildManifest(t, "2.2.9-r3", "v2.2.9-r3", "zip-data", "core-data", true, true)
	plan, err := manifest.InstallPlan(DefaultAllowedHosts)
	if err != nil {
		t.Fatalf("InstallPlan failed: %s", err)
	}

	if len(plan) != 2 {
		t.Fatalf("plan has %d files, want 2: %+v", len(plan), plan)
	}

	names := make(map[string]bool, len(plan))
	for _, file := range plan {
		names[file.Name] = true
		if !IsAllowedTarget(file.Name) {
			t.Errorf("plan contains non whitelisted file %q", file.Name)
		}
	}
	if !names[TargetPortmasterZip] || !names[TargetPortmasterCore] {
		t.Errorf("plan = %v, want %s and %s", names, TargetPortmasterZip, TargetPortmasterCore)
	}
}

func TestInstallPlanRejectsBadArtifacts(t *testing.T) {
	t.Parallel()

	// Missing core artifact.
	manifest := buildManifest(t, "2.2.9-r3", "v2.2.9-r3", "zip-data", "core-data", true, true)
	manifest.Artifacts = withoutCore(manifest.Artifacts)
	manifest.RusManifest.Artifacts = withoutRusCore(manifest.RusManifest.Artifacts)
	if _, err := manifest.InstallPlan(DefaultAllowedHosts); !errors.Is(err, ErrInvalidManifest) {
		t.Errorf("InstallPlan without core returned %q, want ErrInvalidManifest", err)
	}

	// Invalid checksum.
	manifest = buildManifest(t, "2.2.9-r3", "v2.2.9-r3", "zip-data", "core-data", true, true)
	manifest.RusManifest.Artifacts[1].SHA256 = "not-a-checksum"
	if _, err := manifest.InstallPlan(DefaultAllowedHosts); !errors.Is(err, ErrInvalidManifest) {
		t.Errorf("InstallPlan with a broken checksum returned %q, want ErrInvalidManifest", err)
	}

	// Downloads from an unknown host are refused.
	manifest = buildManifest(t, "2.2.9-r3", "v2.2.9-r3", "zip-data", "core-data", true, true)
	manifest.RusManifest.Artifacts[0].URLs = []string{"https://evil.example.com/portmaster.zip"}
	if _, err := manifest.InstallPlan(DefaultAllowedHosts); !errors.Is(err, ErrInvalidDownloadURL) {
		t.Errorf("InstallPlan with a foreign host returned %q, want ErrInvalidDownloadURL", err)
	}

	// The upstream style artifact list is used when the RUS block is absent.
	manifest = buildManifest(t, "2.2.9-r3", "v2.2.9-r3", "zip-data", "core-data", true, false)
	plan, err := manifest.InstallPlan(DefaultAllowedHosts)
	if err != nil {
		t.Fatalf("InstallPlan from the index style list failed: %s", err)
	}
	if len(plan) != 2 {
		t.Errorf("plan from the index style list has %d files, want 2", len(plan))
	}
}

func TestValidateDownloadURL(t *testing.T) {
	t.Parallel()

	hosts := []string{"github.com", "objects.githubusercontent.com"}

	for _, url := range []string{
		"https://github.com/CoreForgeLabs/Portmaster_RUS/releases/download/v2.2.9-r3/portmaster.zip",
		"https://objects.githubusercontent.com/some/file",
	} {
		if err := validateDownloadURL(url, hosts); err != nil {
			t.Errorf("validateDownloadURL(%q) failed: %s", url, err)
		}
	}

	// Plain HTTP is only allowed for loopback hosts.
	loopbackHosts := append(hosts, "127.0.0.1")
	if err := validateDownloadURL("http://127.0.0.1:8080/file", loopbackHosts); err != nil {
		t.Errorf("validateDownloadURL(loopback) failed: %s", err)
	}

	for _, url := range []string{
		"http://github.com/file",
		"https://evil.example.com/file",
		"https://github.com.evil.example.com/file",
		"ftp://github.com/file",
		"file:///C:/Windows/System32/calc.exe",
		"/relative/path",
	} {
		if err := validateDownloadURL(url, hosts); err == nil {
			t.Errorf("validateDownloadURL(%q) did not fail, want an error", url)
		} else if !errors.Is(err, ErrInvalidDownloadURL) {
			t.Errorf("validateDownloadURL(%q) returned %q, want ErrInvalidDownloadURL", url, err)
		}
	}
}

func TestCheckRequiresCommunityChannel(t *testing.T) {
	requests := 0
	client := newTestAPI(t, &requests, serverOptions{})
	configureTest(t, testConfig(client, t.TempDir()))

	if _, err := Check(context.Background(), ChannelOfficial); !errors.Is(err, ErrNotCommunityChannel) {
		t.Fatalf("Check(official) returned %q, want ErrNotCommunityChannel", err)
	}
	if _, err := Check(context.Background(), ChannelOff); !errors.Is(err, ErrNotCommunityChannel) {
		t.Fatalf("Check(off) returned %q, want ErrNotCommunityChannel", err)
	}
	if _, err := CurrentStatus(ChannelOfficial); !errors.Is(err, ErrNotCommunityChannel) {
		t.Fatalf("CurrentStatus(official) returned %q, want ErrNotCommunityChannel", err)
	}
	if _, err := Install(context.Background(), ChannelOff, InstallOptions{Confirm: true}); !errors.Is(err, ErrNotCommunityChannel) {
		t.Fatalf("Install(off) returned %q, want ErrNotCommunityChannel", err)
	}
	if requests != 0 {
		t.Fatalf("the release API was queried %d times, want 0", requests)
	}
}

func TestCheckLatestRelease(t *testing.T) {
	requests := 0
	client := newTestAPI(t, &requests, serverOptions{})
	configureTest(t, testConfig(client, t.TempDir()))

	status, err := Check(context.Background(), ChannelCommunity)
	if err != nil {
		t.Fatalf("Check failed: %s", err)
	}

	if status.Channel != ChannelCommunity {
		t.Errorf("channel = %q, want %q", status.Channel, ChannelCommunity)
	}
	if status.CurrentVersion != "2.2.9" {
		t.Errorf("current version = %q, want %q", status.CurrentVersion, "2.2.9")
	}
	if status.AvailableVersion != "2.2.9-r3" {
		t.Errorf("available version = %q, want %q", status.AvailableVersion, "2.2.9-r3")
	}
	if status.Tag != "v2.2.9-r3" {
		t.Errorf("tag = %q, want %q", status.Tag, "v2.2.9-r3")
	}
	if !status.IsNewer {
		t.Error("isNewer = false, want true")
	}
	if status.ReleaseURL == "" || status.Notes == "" {
		t.Error("release URL or notes are empty")
	}
	if !strings.HasSuffix(status.ManifestURL, "manifest-2.2.9.json") {
		t.Errorf("manifest URL = %q, want the upstream versioned manifest", status.ManifestURL)
	}
	if len(status.Assets) != 3 {
		t.Errorf("assets = %d, want 3", len(status.Assets))
	}

	// The status must be cached and returned without another request.
	cached, err := CurrentStatus(ChannelCommunity)
	if err != nil {
		t.Fatalf("CurrentStatus failed: %s", err)
	}
	if cached.AvailableVersion != status.AvailableVersion {
		t.Errorf("cached version = %q, want %q", cached.AvailableVersion, status.AvailableVersion)
	}
	if requests != 1 {
		t.Errorf("the release API was queried %d times, want 1", requests)
	}
}

func TestCheckNotNewerForSameVersion(t *testing.T) {
	requests := 0
	client := newTestAPI(t, &requests, serverOptions{})

	cfg := testConfig(client, t.TempDir())
	cfg.CurrentVersion = "v2.2.9-r3"
	configureTest(t, cfg)

	status, err := Check(context.Background(), ChannelCommunity)
	if err != nil {
		t.Fatalf("Check failed: %s", err)
	}
	if status.IsNewer {
		t.Error("isNewer = true for the same version")
	}

	// A lower revision is not newer either.
	cfg.CurrentVersion = "v2.2.9-r4"
	configureTest(t, cfg)
	status, err = Check(context.Background(), ChannelCommunity)
	if err != nil {
		t.Fatalf("Check failed: %s", err)
	}
	if status.IsNewer {
		t.Error("isNewer = true for a higher installed revision")
	}
}

func TestCurrentStatusWithoutCheck(t *testing.T) {
	configureTest(t, testConfig(newTestAPI(t, nil, serverOptions{}), t.TempDir()))

	status, err := CurrentStatus(ChannelCommunity)
	if err != nil {
		t.Fatalf("CurrentStatus failed: %s", err)
	}
	if status.Channel != ChannelCommunity || status.CurrentVersion != "2.2.9" {
		t.Errorf("status = %+v, want channel and current version only", status)
	}
	if !status.CheckedAt.IsZero() {
		t.Errorf("checkedAt = %s, want zero", status.CheckedAt)
	}
}

func TestCheckRejectsForeignTag(t *testing.T) {
	requests := 0
	client := newTestAPI(t, &requests, serverOptions{tag: "some-foreign-tag"})
	configureTest(t, testConfig(client, t.TempDir()))

	if _, err := Check(context.Background(), ChannelCommunity); !errors.Is(err, ErrInvalidVersion) {
		t.Fatalf("Check returned %q, want ErrInvalidVersion", err)
	}
}

func TestInstallRequiresConfirmation(t *testing.T) {
	requests := 0
	client := newTestAPI(t, &requests, serverOptions{})
	configureTest(t, testConfig(client, t.TempDir()))

	if _, err := Install(context.Background(), ChannelCommunity, InstallOptions{}); !errors.Is(err, ErrConfirmationRequired) {
		t.Fatalf("Install without confirmation returned %q, want ErrConfirmationRequired", err)
	}
	if requests != 0 {
		t.Fatalf("the release API was queried %d times, want 0", requests)
	}
}

func TestInstallRejectsChecksumMismatch(t *testing.T) {
	requests := 0
	client := newTestAPI(t, &requests, serverOptions{coreSHA: strings.Repeat("ab", 32)})

	binDir := t.TempDir()
	writeFile(t, filepath.Join(binDir, TargetPortmasterZip), "old-zip")
	writeFile(t, filepath.Join(binDir, TargetPortmasterCore), "old-core")
	configureTest(t, testConfig(client, binDir))

	_, err := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true})
	if err == nil {
		t.Fatal("Install did not fail on a checksum mismatch, want an error")
	}
	if !strings.Contains(err.Error(), "verification") {
		t.Errorf("Install returned %q, want a verification error", err)
	}

	// Nothing may have been touched.
	assertFileContent(t, filepath.Join(binDir, TargetPortmasterZip), "old-zip")
	assertFileContent(t, filepath.Join(binDir, TargetPortmasterCore), "old-core")
	assertNoLeftovers(t, binDir)
}

func TestInstallRejectsManifestOfOtherRelease(t *testing.T) {
	requests := 0
	client := newTestAPI(t, &requests, serverOptions{manifestVersion: "2.2.9-r2"})

	binDir := t.TempDir()
	writeFile(t, filepath.Join(binDir, TargetPortmasterCore), "old-core")
	configureTest(t, testConfig(client, binDir))

	if _, err := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true}); !errors.Is(err, ErrInvalidManifest) {
		t.Fatalf("Install returned %q, want ErrInvalidManifest", err)
	}
	assertFileContent(t, filepath.Join(binDir, TargetPortmasterCore), "old-core")
	assertNoLeftovers(t, binDir)
}

func TestInstallRejectsPinnedTagMismatch(t *testing.T) {
	requests := 0
	client := newTestAPI(t, &requests, serverOptions{})

	binDir := t.TempDir()
	writeFile(t, filepath.Join(binDir, TargetPortmasterCore), "old-core")
	configureTest(t, testConfig(client, binDir))

	if _, err := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true, Tag: "v9.9.9-r1"}); err == nil {
		t.Fatal("Install did not fail for a mismatching pinned tag, want an error")
	}
	assertFileContent(t, filepath.Join(binDir, TargetPortmasterCore), "old-core")
}

func TestInstallWithoutNewerRelease(t *testing.T) {
	requests := 0
	client := newTestAPI(t, &requests, serverOptions{})

	cfg := testConfig(client, t.TempDir())
	cfg.CurrentVersion = "2.2.9-r3"
	configureTest(t, cfg)

	if _, err := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true}); !errors.Is(err, ErrNothingToInstall) {
		t.Fatalf("Install returned %q, want ErrNothingToInstall", err)
	}
}

func TestInstallReplacesWhitelistedFilesOnly(t *testing.T) {
	requests := 0
	client := newTestAPI(t, &requests, serverOptions{})

	binDir := t.TempDir()
	writeFile(t, filepath.Join(binDir, TargetPortmasterZip), "old-zip")
	writeFile(t, filepath.Join(binDir, TargetPortmasterCore), "old-core")
	// Files that must never be touched.
	writeFile(t, filepath.Join(binDir, "portmaster.exe"), "keep-ui")
	writeFile(t, filepath.Join(binDir, "assets.zip"), "keep-assets")
	writeFile(t, filepath.Join(binDir, "portmaster-kext.sys"), "keep-kext")
	writeFile(t, filepath.Join(binDir, "uninstall.exe"), "keep-uninstall")

	cfg := testConfig(client, binDir)
	configureTest(t, cfg)

	result, err := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true})
	if err != nil {
		t.Fatalf("Install failed: %s", err)
	}

	if result.Version != "2.2.9-r3" {
		t.Errorf("installed version = %q, want %q", result.Version, "2.2.9-r3")
	}
	if !result.RestartRequired {
		t.Error("restartRequired = false, want true")
	}
	if len(result.Files) != 2 {
		t.Fatalf("installed files = %d, want 2", len(result.Files))
	}

	assertFileContent(t, filepath.Join(binDir, TargetPortmasterZip), "new-zip")
	assertFileContent(t, filepath.Join(binDir, TargetPortmasterCore), "new-core")

	// Everything else is untouched.
	assertFileContent(t, filepath.Join(binDir, "portmaster.exe"), "keep-ui")
	assertFileContent(t, filepath.Join(binDir, "assets.zip"), "keep-assets")
	assertFileContent(t, filepath.Join(binDir, "portmaster-kext.sys"), "keep-kext")
	assertFileContent(t, filepath.Join(binDir, "uninstall.exe"), "keep-uninstall")

	// The previous files are backed up.
	backupDir := filepath.Join(cfg.BackupDir, "2.2.9")
	assertFileContent(t, filepath.Join(backupDir, TargetPortmasterZip), "old-zip")
	assertFileContent(t, filepath.Join(backupDir, TargetPortmasterCore), "old-core")

	// No temporary files are left behind.
	assertNoLeftovers(t, binDir)

	// The cached status now reports the installed version.
	status, err := CurrentStatus(ChannelCommunity)
	if err != nil {
		t.Fatalf("CurrentStatus failed: %s", err)
	}
	if status.InstalledVersion != "2.2.9-r3" || status.IsNewer {
		t.Errorf("status after install = %+v, want installed version without a pending update", status)
	}
}

func TestInstallIntoEmptyDirectory(t *testing.T) {
	requests := 0
	client := newTestAPI(t, &requests, serverOptions{})

	binDir := t.TempDir()
	configureTest(t, testConfig(client, binDir))

	result, err := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true})
	if err != nil {
		t.Fatalf("Install failed: %s", err)
	}
	if len(result.Files) != 2 {
		t.Fatalf("installed files = %d, want 2", len(result.Files))
	}
	assertFileContent(t, filepath.Join(binDir, TargetPortmasterZip), "new-zip")
	assertFileContent(t, filepath.Join(binDir, TargetPortmasterCore), "new-core")
}

// --- helpers ---

const (
	testReleaseAPIURL = "https://api.github.com/repos/CoreForgeLabs/Portmaster_RUS/releases/latest"
	testReleaseBase   = "https://github.com/CoreForgeLabs/Portmaster_RUS/releases/download"
)

// fakeRoundTripper serves requests from an in-memory handler. Tests must not
// depend on sockets: loopback connections are blocked in some build
// environments.
type fakeRoundTripper struct {
	handler http.Handler
}

func (t *fakeRoundTripper) RoundTrip(req *http.Request) (*http.Response, error) {
	recorder := httptest.NewRecorder()
	t.handler.ServeHTTP(recorder, req)
	response := recorder.Result()
	response.Request = req
	return response, nil
}

func testConfig(client *http.Client, binDir string) Config {
	return Config{
		BinDir:         binDir,
		BackupDir:      filepath.Join(binDir, "backup"),
		ReleaseAPIURL:  testReleaseAPIURL,
		CurrentVersion: "2.2.9",
		UserAgent:      "test-agent",
		AllowedHosts:   DefaultAllowedHosts,
		Timeout:        10 * time.Second,
		HTTPClient:     client,
	}
}

type serverOptions struct {
	// tag overrides the release tag.
	tag string
	// manifestVersion overrides the version announced in the manifest.
	manifestVersion string
	// coreSHA overrides the announced checksum of the core binary.
	coreSHA string
}

// buildManifest builds a release manifest.
func buildManifest(
	t *testing.T,
	version string,
	tag string,
	zipData string,
	coreData string,
	withZip bool,
	withRusBlock bool,
) *Manifest {
	t.Helper()

	baseURL := testReleaseBase + "/" + tag
	manifest := &Manifest{
		Name:      "Portmaster RUS",
		Version:   version,
		Published: "2026-12-01T10:00:00Z",
	}

	if withZip {
		manifest.Artifacts = append(manifest.Artifacts, ManifestArtifact{
			Filename: TargetPortmasterZip,
			SHA256:   sha256Hex(zipData),
			URLs:     []string{baseURL + "/portmaster.zip"},
			Platform: "windows_amd64",
			Version:  version,
		})
	}
	manifest.Artifacts = append(manifest.Artifacts, ManifestArtifact{
		Filename: TargetPortmasterCore,
		SHA256:   sha256Hex(coreData),
		URLs:     []string{baseURL + "/portmaster-core.exe"},
		Platform: "windows_amd64",
		Version:  version,
	})

	if withRusBlock {
		manifest.RusManifest = RusManifest{
			ManifestVersion: 1,
			Channel:         "stable",
			Tag:             tag,
			// Derived from the tag: a manifest that announces a revision which
			// does not match its own tag is refused by matchesRelease, and the
			// fixtures must not paper over that.
			Revision: revisionOf(tag),
			Artifacts: []RusArtifact{
				{
					Filename:    "portmaster-ru-" + version + ".zip",
					SHA256:      sha256Hex(zipData),
					Size:        int64(len(zipData)),
					Platform:    "windows_amd64",
					Unpack:      "zip",
					InstallPath: TargetPortmasterZip,
					URLs:        []string{baseURL + "/portmaster.zip"},
				},
				{
					Filename:    "portmaster-core-" + version + "-ru.exe",
					SHA256:      sha256Hex(coreData),
					Size:        int64(len(coreData)),
					Platform:    "windows_amd64",
					InstallPath: TargetPortmasterCore,
					URLs:        []string{baseURL + "/portmaster-core.exe"},
				},
				{
					// Must be ignored by the installer.
					Filename:    "portmaster.exe",
					SHA256:      "ignored",
					InstallPath: "portmaster.exe",
					URLs:        []string{baseURL + "/portmaster.exe"},
				},
			},
		}
	}

	return manifest
}

func withoutCore(artifacts []ManifestArtifact) []ManifestArtifact {
	kept := make([]ManifestArtifact, 0, len(artifacts))
	for _, artifact := range artifacts {
		if artifact.Filename != TargetPortmasterCore {
			kept = append(kept, artifact)
		}
	}
	return kept
}

func withoutRusCore(artifacts []RusArtifact) []RusArtifact {
	kept := make([]RusArtifact, 0, len(artifacts))
	for _, artifact := range artifacts {
		if strings.EqualFold(artifact.InstallPath, TargetPortmasterCore) {
			continue
		}
		kept = append(kept, artifact)
	}
	return kept
}

// newTestAPI returns an HTTP client that serves a fake GitHub release API.
func newTestAPI(t *testing.T, requests *int, opts serverOptions) *http.Client {
	t.Helper()

	const (
		zipData  = "new-zip"
		coreData = "new-core"
	)

	tag := opts.tag
	if tag == "" {
		tag = "v2.2.9-r3"
	}
	version := strings.TrimPrefix(tag, "v")
	manifestVersion := opts.manifestVersion
	if manifestVersion == "" {
		manifestVersion = version
	}

	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if requests != nil {
			*requests++
		}

		switch r.URL.Path {
		case "/repos/CoreForgeLabs/Portmaster_RUS/releases/latest":
			assets := []ReleaseAsset{
				{Name: TargetPortmasterZip, URL: testReleaseBase + "/" + tag + "/portmaster.zip", Size: int64(len(zipData))},
				{Name: TargetPortmasterCore, URL: testReleaseBase + "/" + tag + "/portmaster-core.exe", Size: int64(len(coreData))},
				{
					// The publisher names the manifest after the upstream version
					// ("manifest-2.2.9.json"), not after the tag.
					Name: "manifest-" + upstreamVersion(tag) + ".json",
					URL:  testReleaseBase + "/" + tag + "/manifest-" + upstreamVersion(tag) + ".json",
				},
			}
			release := Release{
				TagName:     tag,
				Name:        "Portmaster RUS " + version,
				HTMLURL:     "https://github.com/CoreForgeLabs/Portmaster_RUS/releases/tag/" + tag,
				Body:        "Test release notes.",
				PublishedAt: time.Date(2026, 12, 1, 10, 0, 0, 0, time.UTC),
				Assets:      assets,
			}
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(release)

		case "/CoreForgeLabs/Portmaster_RUS/releases/download/" + tag + "/manifest-" + upstreamVersion(tag) + ".json":
			manifest := buildManifest(t, manifestVersion, tag, zipData, coreData, true, true)
			if opts.coreSHA != "" {
				manifest.RusManifest.Artifacts[1].SHA256 = opts.coreSHA
				manifest.Artifacts[1].SHA256 = opts.coreSHA
			}
			data, err := json.Marshal(manifest)
			if err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write(data)

		case "/CoreForgeLabs/Portmaster_RUS/releases/download/" + tag + "/portmaster.zip":
			_, _ = io.WriteString(w, zipData)

		case "/CoreForgeLabs/Portmaster_RUS/releases/download/" + tag + "/portmaster-core.exe":
			_, _ = io.WriteString(w, coreData)

		default:
			http.NotFound(w, r)
		}
	})

	return &http.Client{Transport: &fakeRoundTripper{handler: handler}}
}

func writeFile(t *testing.T, path, content string) {
	t.Helper()
	if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
		t.Fatalf("failed to write %s: %s", path, err)
	}
}

func assertFileContent(t *testing.T, path, want string) {
	t.Helper()

	content, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("failed to read %s: %s", path, err)
	}
	if string(content) != want {
		t.Errorf("%s = %q, want %q", path, string(content), want)
	}
}

func assertNoLeftovers(t *testing.T, dir string) {
	t.Helper()

	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatalf("failed to read %s: %s", dir, err)
	}
	for _, entry := range entries {
		if strings.HasSuffix(entry.Name(), stagedSuffix) || strings.HasSuffix(entry.Name(), oldSuffix) {
			t.Errorf("leftover temporary file: %s", entry.Name())
		}
	}
}
