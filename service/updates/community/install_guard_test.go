package community

// Regression tests for the installation guard of the community channel.
//
// Every test here covers a finding of work/audit/02-updates.md:
//
//   - BLOCKER-1: two concurrent Install calls must not be able to produce a mixed
//     pair of portmaster.zip and portmaster-core.exe;
//   - MAJOR-1: the download of ~46 MB must have its own budget and its own error
//     message, separate from the short budget of the release check;
//   - MAJOR-2: an installation must never run on a stale answer (fallback
//     manifest after a rate limit);
//   - MINOR-1: the manifest asset is named after the upstream version, not after
//     the tag;
//   - MINOR-2: a redirect may not leave the host allow list;
//   - MINOR-3: the announced mirror URLs are tried one after the other;
//   - NIT-7: a manifest without a manifestVersion is refused.

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"
)

// --- helpers ---

// slowBody is a response body that hands out its payload in timed chunks, which
// is what a slow line looks like to io.Copy.
type slowBody struct {
	ctx    context.Context
	data   []byte
	chunks int
	delay  time.Duration
	pos    int
}

func (b *slowBody) Read(p []byte) (int, error) {
	if b.pos >= len(b.data) {
		return 0, io.EOF
	}
	select {
	case <-b.ctx.Done():
		return 0, b.ctx.Err()
	case <-time.After(b.delay):
	}

	step := (len(b.data) + b.chunks - 1) / b.chunks
	if step < 1 {
		step = 1
	}
	end := b.pos + step
	if end > len(b.data) {
		end = len(b.data)
	}
	n := copy(p, b.data[b.pos:end])
	b.pos += n
	return n, nil
}

func (b *slowBody) Close() error { return nil }

// slowArtifactTransport answers the release API and the manifest from handler
// and streams the artifact payloads in timed chunks.
type slowArtifactTransport struct {
	handler http.Handler
	payload map[string]string
	chunks  int
	delay   time.Duration
}

func (t *slowArtifactTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	for name, content := range t.payload {
		if !strings.HasSuffix(req.URL.Path, "/"+name) {
			continue
		}
		return &http.Response{
			StatusCode: http.StatusOK,
			Status:     "200 OK",
			Header:     http.Header{},
			Body: &slowBody{
				ctx:    req.Context(),
				data:   []byte(content),
				chunks: t.chunks,
				delay:  t.delay,
			},
			Request: req,
		}, nil
	}

	recorder := httptest.NewRecorder()
	t.handler.ServeHTTP(recorder, req)
	response := recorder.Result()
	response.Request = req
	return response, nil
}

// slowArtifactClient returns a client that serves the release API of a standard
// test release and delays the artifact bodies of the given size.
func slowArtifactClient(t *testing.T, tag string, chunks int, delay time.Duration) *http.Client {
	t.Helper()

	api := &hardeningAPI{tag: tag}
	fake, ok := api.client(t).Transport.(*fakeRoundTripper)
	if !ok {
		t.Fatal("the test API does not use the fake round tripper")
	}

	return &http.Client{Transport: &slowArtifactTransport{
		handler: fake.handler,
		payload: map[string]string{
			TargetPortmasterZip:  "new-zip",
			TargetPortmasterCore: "new-core",
		},
		chunks: chunks,
		delay:  delay,
	}}
}

// releaseHandler serves a release whose only manifest asset has the given name,
// which is exactly what a release published by scripts/publish-release.ps1
// contains.
func releaseHandler(t *testing.T, tag, manifestAsset string, manifest *Manifest) http.Handler {
	t.Helper()

	manifestData, err := json.Marshal(manifest)
	if err != nil {
		t.Fatalf("failed to marshal the test manifest: %s", err)
	}

	base := testReleaseBase + "/" + tag
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/repos/CoreForgeLabs/Portmaster_RUS/releases/latest":
			release := Release{
				TagName:     tag,
				HTMLURL:     "https://github.com/CoreForgeLabs/Portmaster_RUS/releases/tag/" + tag,
				PublishedAt: time.Date(2026, 12, 1, 10, 0, 0, 0, time.UTC),
				Assets: []ReleaseAsset{
					{Name: TargetPortmasterZip, URL: base + "/portmaster.zip", Size: int64(len("new-zip"))},
					{Name: TargetPortmasterCore, URL: base + "/portmaster-core.exe", Size: int64(len("new-core"))},
					{Name: manifestAsset, URL: base + "/" + manifestAsset},
				},
			}
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(release)

		case "/CoreForgeLabs/Portmaster_RUS/releases/download/" + tag + "/" + manifestAsset:
			_, _ = w.Write(manifestData)

		case "/CoreForgeLabs/Portmaster_RUS/releases/download/" + tag + "/portmaster.zip":
			_, _ = io.WriteString(w, "new-zip")

		case "/CoreForgeLabs/Portmaster_RUS/releases/download/" + tag + "/portmaster-core.exe":
			_, _ = io.WriteString(w, "new-core")

		default:
			http.NotFound(w, r)
		}
	})
}

// installTestConfig configures the package for a full Install against handler.
func installTestConfig(t *testing.T, handler http.Handler, binDir, currentVersion string) Config {
	t.Helper()

	cfg := testConfig(&http.Client{Transport: &fakeRoundTripper{handler: handler}}, binDir)
	cfg.CurrentVersion = currentVersion
	configureTest(t, cfg)
	return cfg
}

// --- BLOCKER-1: one installation at a time ---

// TestInstallRefusesConcurrentInstall is the regression test of BLOCKER-1: while
// one installation is running, a second one must be refused instead of
// downloading into the same staging file and swapping the same targets. The
// binary directory must always hold either both old or both new files.
func TestInstallRefusesConcurrentInstall(t *testing.T) {
	for round := 0; round < 3; round++ {
		binDir, _ := prepareBinDir(t)

		// Slow artifacts keep the first installation inside the critical section
		// while the second one starts.
		cfg := testConfig(slowArtifactClient(t, "v2.2.9-r3", 10, 50*time.Millisecond), binDir)
		cfg.CurrentVersion = "2.2.9"
		configureTest(t, cfg)

		type outcome struct {
			result *InstallResult
			err    error
		}
		first := make(chan outcome, 1)
		go func() {
			result, err := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true})
			first <- outcome{result: result, err: err}
		}()

		// Let the first call take the lock and start downloading.
		time.Sleep(80 * time.Millisecond)

		secondResult, secondErr := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true})
		firstOutcome := <-first

		if secondErr == nil || secondResult != nil {
			t.Fatalf("round %d: the second installation was not refused: %+v", round, secondResult)
		}
		if !errors.Is(secondErr, ErrInstallInProgress) {
			t.Fatalf("round %d: second installation error = %v, want ErrInstallInProgress", round, secondErr)
		}
		if firstOutcome.err != nil {
			t.Fatalf("round %d: the first installation failed: %s", round, firstOutcome.err)
		}

		// Both files belong to the same release: no mixed pair, no missing file.
		assertFileContent(t, filepath.Join(binDir, TargetPortmasterZip), "new-zip")
		assertFileContent(t, filepath.Join(binDir, TargetPortmasterCore), "new-core")
		assertNoStagingFiles(t, binDir)
	}
}

// TestInstallRefusesWhileTheLockIsHeld pins the guard itself: with the lock taken
// the installer must fail immediately, before it touches the network or the
// binary directory.
func TestInstallRefusesWhileTheLockIsHeld(t *testing.T) {
	binDir, before := prepareBinDir(t)
	api := &hardeningAPI{tag: "v2.2.9-r3"}
	cfg := testConfig(api.client(t), binDir)
	cfg.CurrentVersion = "2.2.9"
	configureTest(t, cfg)

	err := func() error {
		installLock.Lock()
		defer installLock.Unlock()

		_, installErr := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true})
		return installErr
	}()

	if !errors.Is(err, ErrInstallInProgress) {
		t.Fatalf("error = %v, want ErrInstallInProgress", err)
	}
	if api.requests != 0 {
		t.Errorf("the refused installation queried the release API %d times, want 0", api.requests)
	}
	assertUnchanged(t, binDir, before)
}

// TestInstallReleasesTheLockOnFailure proves that a failed installation does not
// leave the lock behind: the next attempt has to start normally.
func TestInstallReleasesTheLockOnFailure(t *testing.T) {
	binDir, _ := prepareBinDir(t)
	api := &hardeningAPI{tag: "v2.2.9-r3"}
	cfg := testConfig(api.client(t), binDir)
	cfg.CurrentVersion = "2.2.9"
	configureTest(t, cfg)

	_, err := Install(context.Background(), ChannelCommunity, InstallOptions{
		Confirm: true,
		Tag:     "v0.0.0",
	})
	if err == nil {
		t.Fatal("the installation of a foreign tag was accepted")
	}

	// A second, valid call must not be refused with ErrInstallInProgress.
	result, err := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true})
	if errors.Is(err, ErrInstallInProgress) {
		t.Fatal("the failed installation left the install lock taken")
	}
	if err != nil {
		t.Fatalf("the installation after a failed one failed too: %s", err)
	}
	if result == nil || len(result.Files) != len(AllowedTargets) {
		t.Fatalf("unexpected install result: %+v", result)
	}
}

// --- MAJOR-1: the download has its own budget ---

// TestInstallDownloadsWithItsOwnBudget is the regression test of MAJOR-1: the
// short budget of the release check must not cap the artifact download. The
// artifacts here take ~1 s per file, which is far above cfg.Timeout.
func TestInstallDownloadsWithItsOwnBudget(t *testing.T) {
	binDir, _ := prepareBinDir(t)

	cfg := testConfig(slowArtifactClient(t, "v2.2.9-r3", 10, 100*time.Millisecond), binDir)
	cfg.CurrentVersion = "2.2.9"
	cfg.Timeout = 200 * time.Millisecond
	cfg.DownloadTimeout = 30 * time.Second
	configureTest(t, cfg)

	result, err := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true})
	if err != nil {
		t.Fatalf("install failed although the download budget was sufficient: %s", err)
	}
	if result.Version != "2.2.9-r3" {
		t.Errorf("installed version = %q, want %q", result.Version, "2.2.9-r3")
	}

	assertFileContent(t, filepath.Join(binDir, TargetPortmasterZip), "new-zip")
	assertFileContent(t, filepath.Join(binDir, TargetPortmasterCore), "new-core")
	assertNoStagingFiles(t, binDir)
}

// TestInstallReportsDownloadLimitAndProgress covers the error text of a download
// that ran out of its budget: it has to name the file, the limit and how much was
// transferred.
func TestInstallReportsDownloadLimitAndProgress(t *testing.T) {
	binDir, before := prepareBinDir(t)

	cfg := testConfig(slowArtifactClient(t, "v2.2.9-r3", 20, 100*time.Millisecond), binDir)
	cfg.CurrentVersion = "2.2.9"
	cfg.Timeout = 5 * time.Second
	cfg.DownloadTimeout = 300 * time.Millisecond
	configureTest(t, cfg)

	_, err := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true})
	if err == nil {
		t.Fatal("the installation succeeded although the download budget expired")
	}
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("error = %v, want a deadline error", err)
	}

	message := err.Error()
	for _, want := range []string{
		TargetPortmasterZip,
		" of at most " + strconv.FormatInt(maxArtifactSize, 10) + " bytes",
		"download budget of 300ms ran out",
	} {
		if !strings.Contains(message, want) {
			t.Errorf("the error message does not contain %q: %s", want, message)
		}
	}

	// A failed download must not replace anything and must not leave a staging
	// file behind.
	assertUnchanged(t, binDir, before)
	assertNoStagingFiles(t, binDir)
}

// --- MAJOR-2: never install from a stale answer ---

// TestInstallRefusesStaleRelease is the regression test of MAJOR-2: when the
// release check falls back to the manifest alias because GitHub rate limited the
// request, the installation must refuse instead of installing whatever the alias
// still points to.
func TestInstallRefusesStaleRelease(t *testing.T) {
	binDir, before := prepareBinDir(t)

	api := &scriptedReleaseAPI{answers: []func(t *testing.T, w http.ResponseWriter, r *http.Request){
		answerRateLimit(http.StatusForbidden),
	}}
	manifest := buildManifest(t, "2.2.9", "v2.2.9-r5", "new-zip", "new-core", true, true)
	manifestData, err := json.Marshal(manifest)
	if err != nil {
		t.Fatalf("failed to marshal the fallback manifest: %s", err)
	}

	// The fallback manifest describes a complete release, artifacts included: an
	// installer that does not look at Status.Stale would install it happily.
	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Host == "api.github.com" {
			api.handler(t).ServeHTTP(w, r)
			return
		}
		switch {
		case strings.HasSuffix(r.URL.Path, "/"+TargetPortmasterZip):
			_, _ = io.WriteString(w, "new-zip")
		case strings.HasSuffix(r.URL.Path, "/"+TargetPortmasterCore):
			_, _ = io.WriteString(w, "new-core")
		default:
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write(manifestData)
		}
	})

	installTestConfig(t, handler, binDir, "2.2.9")

	_, err = Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true})
	if err == nil {
		t.Fatal("the installation ran on a stale answer and reported success")
	}
	if !errors.Is(err, ErrStaleRelease) {
		t.Fatalf("error = %v, want ErrStaleRelease", err)
	}

	// Nothing may be touched, and no staging file may be left behind.
	assertUnchanged(t, binDir, before)
	assertNoStagingFiles(t, binDir)
}

// --- MINOR-1: the manifest is named after the upstream version ---

// TestFindManifestAssetOrder pins the lookup order of the manifest asset.
func TestFindManifestAssetOrder(t *testing.T) {
	base := testReleaseBase + "/v2.2.9-r11"

	for _, tc := range []struct {
		name   string
		tag    string
		assets []ReleaseAsset
		want   string
	}{
		{
			name: "upstream version wins over the alias",
			tag:  "v2.2.9-r11",
			assets: []ReleaseAsset{
				{Name: "manifest.json", URL: base + "/manifest.json"},
				{Name: "manifest-2.2.9.json", URL: base + "/manifest-2.2.9.json"},
			},
			want: base + "/manifest-2.2.9.json",
		},
		{
			name: "stable alias without a versioned asset",
			tag:  "v2.2.9-r11",
			assets: []ReleaseAsset{
				{Name: "portmaster.zip", URL: base + "/portmaster.zip"},
				{Name: "manifest.json", URL: base + "/manifest.json"},
			},
			want: base + "/manifest.json",
		},
		{
			name: "channel document as the last documented name",
			tag:  "v2.2.9-r11",
			assets: []ReleaseAsset{
				{Name: "portmaster.zip", URL: base + "/portmaster.zip"},
				{Name: "channel-stable-ru.json", URL: base + "/channel-stable-ru.json"},
			},
			want: base + "/channel-stable-ru.json",
		},
		{
			name: "legacy asset named after the tag",
			tag:  "v2.2.9-r11",
			assets: []ReleaseAsset{
				{Name: "manifest-2.2.9-r11.json", URL: base + "/manifest-2.2.9-r11.json"},
			},
			want: base + "/manifest-2.2.9-r11.json",
		},
		{
			name: "any other manifest",
			tag:  "v2.2.9-r11",
			assets: []ReleaseAsset{
				{Name: "manifest-2.2.8.json", URL: base + "/manifest-2.2.8.json"},
			},
			want: base + "/manifest-2.2.8.json",
		},
		{
			name:   "no manifest at all",
			tag:    "v2.2.9-r11",
			assets: []ReleaseAsset{{Name: "portmaster.zip", URL: base + "/portmaster.zip"}},
			want:   "",
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got := findManifestAsset(&Release{TagName: tc.tag, Assets: tc.assets})
			if got != tc.want {
				t.Errorf("findManifestAsset = %q, want %q", got, tc.want)
			}
		})
	}
}

// TestInstallFindsUpstreamVersionedManifest covers the release shape of the
// publisher: a tag with the RUS revision, a manifest named after the upstream
// version and no stable alias.
func TestInstallFindsUpstreamVersionedManifest(t *testing.T) {
	const tag = "v2.2.9-r11"

	binDir, _ := prepareBinDir(t)
	manifest := buildManifest(t, "2.2.9", tag, "new-zip", "new-core", true, true)
	installTestConfig(t, releaseHandler(t, tag, "manifest-2.2.9.json", manifest), binDir, "2.2.9")

	if _, err := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true}); err != nil {
		t.Fatalf("install without the manifest.json alias failed: %s", err)
	}

	assertFileContent(t, filepath.Join(binDir, TargetPortmasterZip), "new-zip")
	assertFileContent(t, filepath.Join(binDir, TargetPortmasterCore), "new-core")
}

// --- MINOR-2: redirects must stay on allowed hosts ---

// TestDefaultClientHasNoGlobalTimeoutAndChecksRedirects pins the client the
// package uses when no client is injected.
func TestDefaultClientHasNoGlobalTimeoutAndChecksRedirects(t *testing.T) {
	client := Config{AllowedHosts: DefaultAllowedHosts}.client()

	if client.Timeout != 0 {
		t.Errorf("client timeout = %s, want none (the deadline belongs to the request context)", client.Timeout)
	}
	if client.CheckRedirect == nil {
		t.Fatal("the default client does not check redirect targets")
	}

	foreign, err := http.NewRequest(http.MethodGet, "https://evil.example/payload.bin", http.NoBody)
	if err != nil {
		t.Fatalf("failed to build the request: %s", err)
	}
	if err := client.CheckRedirect(foreign, nil); !errors.Is(err, ErrInvalidDownloadURL) {
		t.Errorf("redirect to a foreign host: error = %v, want ErrInvalidDownloadURL", err)
	}

	allowed, err := http.NewRequest(http.MethodGet, "https://release-assets.githubusercontent.com/asset", http.NoBody)
	if err != nil {
		t.Fatalf("failed to build the request: %s", err)
	}
	if err := client.CheckRedirect(allowed, nil); err != nil {
		t.Errorf("redirect to an allowed host was refused: %s", err)
	}
}

// TestDownloadRejectsRedirectToForeignHost covers the whole path: a redirect that
// leaves the allow list has to fail the download.
func TestDownloadRejectsRedirectToForeignHost(t *testing.T) {
	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Host == "evil.example" {
			_, _ = io.WriteString(w, "new-zip")
			return
		}
		w.Header().Set("Location", "https://evil.example/payload.bin")
		w.WriteHeader(http.StatusFound)
	})

	cfg := testConfig(nil, t.TempDir())
	cfg.HTTPClient = &http.Client{
		Transport:     &fakeRoundTripper{handler: handler},
		CheckRedirect: redirectPolicy(cfg.AllowedHosts),
	}

	target := filepath.Join(t.TempDir(), "artifact.bin")
	err := downloadFile(context.Background(), cfg, InstallFile{
		Name: TargetPortmasterZip,
		URLs: []string{testReleaseBase + "/v2.2.9-r3/portmaster.zip"},
	}, target, maxArtifactSize)
	if !errors.Is(err, ErrInvalidDownloadURL) {
		t.Fatalf("download error = %v, want ErrInvalidDownloadURL", err)
	}
	if _, statErr := os.Stat(target); statErr == nil {
		t.Error("the refused redirect still wrote the staging file")
	}
}

// TestDownloadFollowsAllowedRedirect proves that the guard does not break the
// redirect GitHub itself uses for release assets.
func TestDownloadFollowsAllowedRedirect(t *testing.T) {
	allowedHost := "https://release-assets.githubusercontent.com"

	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Host == "release-assets.githubusercontent.com" {
			_, _ = io.WriteString(w, "new-zip")
			return
		}
		w.Header().Set("Location", allowedHost+"/asset/portmaster.zip")
		w.WriteHeader(http.StatusFound)
	})

	cfg := testConfig(nil, t.TempDir())
	cfg.HTTPClient = &http.Client{
		Transport:     &fakeRoundTripper{handler: handler},
		CheckRedirect: redirectPolicy(cfg.AllowedHosts),
	}

	target := filepath.Join(t.TempDir(), "artifact.bin")
	err := downloadFile(context.Background(), cfg, InstallFile{
		Name: TargetPortmasterZip,
		URLs: []string{testReleaseBase + "/v2.2.9-r3/portmaster.zip"},
	}, target, maxArtifactSize)
	if err != nil {
		t.Fatalf("a redirect to an allowed host failed the download: %s", err)
	}
	assertFileContent(t, target, "new-zip")
}

// --- MINOR-3: the mirror URLs are tried ---

// TestInstallUsesMirrorURLs covers the case where the first announced URL fails
// and a second one works: the installation must not depend on the first host.
func TestInstallUsesMirrorURLs(t *testing.T) {
	const tag = "v2.2.9-r3"
	binDir, _ := prepareBinDir(t)

	manifest := buildManifest(t, "2.2.9", tag, "new-zip", "new-core", true, true)
	base := testReleaseBase + "/" + tag
	// The first URL of the zip is dead, the second one is the working asset.
	manifest.RusManifest.Artifacts[0].URLs = []string{base + "/mirror-one/portmaster.zip", base + "/portmaster.zip"}
	manifest.Artifacts[0].URLs = []string{base + "/mirror-one/portmaster.zip", base + "/portmaster.zip"}

	handler := releaseHandler(t, tag, "manifest-2.2.9.json", manifest)
	installTestConfig(t, handler, binDir, "2.2.9")

	if _, err := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true}); err != nil {
		t.Fatalf("install failed although a working mirror was announced: %s", err)
	}

	assertFileContent(t, filepath.Join(binDir, TargetPortmasterZip), "new-zip")
	assertFileContent(t, filepath.Join(binDir, TargetPortmasterCore), "new-core")
}

// --- NIT-7: a manifest of unknown schema is refused ---

// TestParseManifestRequiresManifestVersion covers a manifest with a RUS block but
// without manifestVersion: it describes an unknown schema and must be refused.
func TestParseManifestRequiresManifestVersion(t *testing.T) {
	manifest := buildManifest(t, "2.2.9", "v2.2.9-r3", "new-zip", "new-core", true, true)
	manifest.RusManifest.ManifestVersion = 0

	data, err := json.Marshal(manifest)
	if err != nil {
		t.Fatalf("failed to marshal the manifest: %s", err)
	}
	if _, err := ParseManifest(data); !errors.Is(err, ErrInvalidManifest) {
		t.Errorf("manifest without a version: error = %v, want ErrInvalidManifest", err)
	}

	// A manifest without a RUS block is still a valid upstream style manifest.
	plain := buildManifest(t, "2.2.9", "v2.2.9-r3", "new-zip", "new-core", true, false)
	data, err = json.Marshal(plain)
	if err != nil {
		t.Fatalf("failed to marshal the manifest: %s", err)
	}
	if _, err := ParseManifest(data); err != nil {
		t.Errorf("manifest without a RUS block was refused: %s", err)
	}
}

// --- cross-process guard: the OS lock is part of the installation path ---

// TestInstallRefusesWhileAnotherProcessHoldsTheLock covers the cross-process case
// of BLOCKER-1: the lock is held by "another process" (a second handle on the
// same lock file of the same data directory), and the installer has to refuse
// before it touches the network or the binary directory. The lock file must
// live in the data directory, not in the binary or working directory.
func TestInstallRefusesWhileAnotherProcessHoldsTheLock(t *testing.T) {
	binDir, before := prepareBinDir(t)
	dataDir := t.TempDir()

	api := &hardeningAPI{tag: "v2.2.9-r3"}
	cfg := testConfig(api.client(t), binDir)
	// The layout core/update_config.go configures: both paths are built from the
	// data directory of the core.
	cfg.BackupDir = filepath.Join(dataDir, DefaultBackupDirName)
	cfg.CacheFile = filepath.Join(dataDir, "ru-update-cache.json")
	cfg.CurrentVersion = "2.2.9"
	configureTest(t, cfg)

	lockPath, err := installLockPath(cfg)
	if err != nil {
		t.Fatalf("no installation lock path: %s", err)
	}
	if want := filepath.Join(dataDir, installLockFileName); lockPath != want {
		t.Fatalf("the installation lock is at %q, want %q in the data directory", lockPath, want)
	}

	holder := &installFileLock{}
	if err := holder.acquire(lockPath); err != nil {
		t.Fatalf("failed to take the installation lock: %s", err)
	}

	result, err := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true})
	if !errors.Is(err, ErrInstallInProgress) {
		holder.release()
		t.Fatalf("Install with a held installation lock = %v, want ErrInstallInProgress", err)
	}
	if result != nil {
		holder.release()
		t.Fatalf("the refused installation reported a result: %+v", result)
	}
	if api.requests != 0 {
		t.Errorf("the refused installation queried the release API %d times, want 0", api.requests)
	}
	assertUnchanged(t, binDir, before)

	// With the lock released the very same call goes through: the guard must not
	// leave a stale lock behind.
	holder.release()

	if _, err := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true}); err != nil {
		t.Fatalf("installation after the lock was released failed: %s", err)
	}
	assertFileContent(t, filepath.Join(binDir, TargetPortmasterZip), "new-zip")
	assertFileContent(t, filepath.Join(binDir, TargetPortmasterCore), "new-core")
}

// TestInstallReleasesTheFileLock covers every exit of the critical section: after
// a refused and after a successful installation the OS lock has to be free again
// and the lock file has to sit in the data directory.
func TestInstallReleasesTheFileLock(t *testing.T) {
	binDir, _ := prepareBinDir(t)
	dataDir := t.TempDir()

	api := &hardeningAPI{tag: "v2.2.9-r3"}
	cfg := testConfig(api.client(t), binDir)
	cfg.BackupDir = filepath.Join(dataDir, DefaultBackupDirName)
	cfg.CacheFile = filepath.Join(dataDir, "ru-update-cache.json")
	cfg.CurrentVersion = "2.2.9"
	configureTest(t, cfg)

	lockPath, err := installLockPath(cfg)
	if err != nil {
		t.Fatalf("no installation lock path: %s", err)
	}

	// A failed installation owns the lock as long as it runs and must hand it
	// back when it returns.
	if _, err := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true, Tag: "v0.0.0"}); err == nil {
		t.Fatal("an installation of a foreign tag succeeded")
	}
	assertLockIsFree(t, lockPath)

	if _, err := Install(context.Background(), ChannelCommunity, InstallOptions{Confirm: true}); err != nil {
		t.Fatalf("installation failed: %s", err)
	}
	assertLockIsFree(t, lockPath)

	if _, err := os.Stat(lockPath); err != nil {
		t.Errorf("no lock file in the data directory %q: %s", dataDir, err)
	}
}
