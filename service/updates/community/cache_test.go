package community

import (
	"context"
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"
)

// scriptedReleaseAPI answers the release endpoint with a prepared script. Every
// answer may look at the request, so the conditional request headers can be
// checked as well.
type scriptedReleaseAPI struct {
	mu       sync.Mutex
	requests []*http.Request
	answers  []func(t *testing.T, w http.ResponseWriter, r *http.Request)
}

func (api *scriptedReleaseAPI) handler(t *testing.T) http.Handler {
	t.Helper()

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		api.mu.Lock()
		api.requests = append(api.requests, r.Clone(r.Context()))
		index := len(api.requests) - 1
		api.mu.Unlock()

		if index >= len(api.answers) {
			index = len(api.answers) - 1
		}
		api.answers[index](t, w, r)
	})
}

func (api *scriptedReleaseAPI) requestCount() int {
	api.mu.Lock()
	defer api.mu.Unlock()

	return len(api.requests)
}

func (api *scriptedReleaseAPI) request(index int) *http.Request {
	api.mu.Lock()
	defer api.mu.Unlock()

	return api.requests[index]
}

// releaseDocument builds a minimal GitHub release document.
func releaseDocument(t *testing.T, tag string) []byte {
	t.Helper()

	release := Release{
		TagName:     tag,
		Name:        "Portmaster RUS " + tag,
		HTMLURL:     "https://github.com/CoreForgeLabs/Portmaster_RUS/releases/tag/" + tag,
		Body:        "Test release notes.",
		PublishedAt: time.Date(2026, 12, 1, 10, 0, 0, 0, time.UTC),
		Assets: []ReleaseAsset{
			{Name: TargetPortmasterZip, URL: testReleaseBase + "/" + tag + "/portmaster.zip"},
			{Name: "manifest-" + upstreamVersion(tag) + ".json", URL: testReleaseBase + "/" + tag + "/manifest.json"},
		},
	}

	data, err := json.Marshal(release)
	if err != nil {
		t.Fatalf("failed to marshal the release document: %s", err)
	}

	return data
}

func answerReleaseWithETag(body []byte, etag string) func(t *testing.T, w http.ResponseWriter, r *http.Request) {
	return func(t *testing.T, w http.ResponseWriter, r *http.Request) {
		t.Helper()

		w.Header().Set("Content-Type", "application/json")
		if etag != "" {
			w.Header().Set("ETag", etag)
		}
		_, _ = w.Write(body)
	}
}

func answerNotModified() func(t *testing.T, w http.ResponseWriter, r *http.Request) {
	return func(t *testing.T, w http.ResponseWriter, r *http.Request) {
		t.Helper()

		w.WriteHeader(http.StatusNotModified)
	}
}

func answerRateLimit(status int) func(t *testing.T, w http.ResponseWriter, r *http.Request) {
	return func(t *testing.T, w http.ResponseWriter, r *http.Request) {
		t.Helper()

		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("X-RateLimit-Remaining", "0")
		w.WriteHeader(status)
		_, _ = w.Write([]byte(`{"message":"API rate limit exceeded for 78.40.209.163."}`))
	}
}

// TestCheckUsesConditionalRequests proves that a repeated check reuses the cached
// release document: the second request carries If-None-Match and a 304 answer is
// enough to report the release.
func TestCheckUsesConditionalRequests(t *testing.T) {
	body := releaseDocument(t, "v2.2.9-r4")
	api := &scriptedReleaseAPI{answers: []func(t *testing.T, w http.ResponseWriter, r *http.Request){
		answerReleaseWithETag(body, `"etag-1"`),
		answerNotModified(),
	}}

	cacheFile := filepath.Join(t.TempDir(), "data", "ru-update-cache.json")
	cfg := testConfig(&http.Client{Transport: &fakeRoundTripper{handler: api.handler(t)}}, t.TempDir())
	cfg.CacheFile = cacheFile
	configureTest(t, cfg)

	first, err := Check(context.Background(), ChannelCommunity)
	if err != nil {
		t.Fatalf("first Check failed: %s", err)
	}
	if first.Tag != "v2.2.9-r4" {
		t.Errorf("tag = %q, want %q", first.Tag, "v2.2.9-r4")
	}
	if first.Stale {
		t.Error("first answer is marked stale, want a fresh one")
	}
	if _, err := os.Stat(cacheFile); err != nil {
		t.Errorf("the release document was not cached: %s", err)
	}

	second, err := Check(context.Background(), ChannelCommunity)
	if err != nil {
		t.Fatalf("second Check failed: %s", err)
	}
	if second.Tag != "v2.2.9-r4" {
		t.Errorf("tag of the 304 answer = %q, want %q", second.Tag, "v2.2.9-r4")
	}
	if second.Stale {
		t.Error("a 304 answer is not stale: the ETag confirmed the cache")
	}

	if got := api.requestCount(); got != 2 {
		t.Fatalf("requests = %d, want 2", got)
	}
	if got := api.request(1).Header.Get("If-None-Match"); got != `"etag-1"` {
		t.Errorf("If-None-Match = %q, want %q", got, `"etag-1"`)
	}
}

// TestCheckFallsBackToCachedReleaseOnRateLimit proves that a rate limited check
// still reports the last known release instead of failing: GitHub allows 60
// anonymous requests per hour per address, which a shared address burns quickly.
func TestCheckFallsBackToCachedReleaseOnRateLimit(t *testing.T) {
	body := releaseDocument(t, "v2.2.9-r4")
	api := &scriptedReleaseAPI{answers: []func(t *testing.T, w http.ResponseWriter, r *http.Request){
		answerReleaseWithETag(body, `"etag-1"`),
		answerRateLimit(http.StatusForbidden),
	}}

	cfg := testConfig(&http.Client{Transport: &fakeRoundTripper{handler: api.handler(t)}}, t.TempDir())
	cfg.CacheFile = filepath.Join(t.TempDir(), "ru-update-cache.json")
	configureTest(t, cfg)

	if _, err := Check(context.Background(), ChannelCommunity); err != nil {
		t.Fatalf("first Check failed: %s", err)
	}

	limited, err := Check(context.Background(), ChannelCommunity)
	if err != nil {
		t.Fatalf("Check behind a rate limit failed instead of using the cache: %s", err)
	}
	if limited.Tag != "v2.2.9-r4" {
		t.Errorf("tag = %q, want the cached %q", limited.Tag, "v2.2.9-r4")
	}
	if !limited.Stale {
		t.Error("the cached answer is not marked stale")
	}
	if limited.ReleaseURL == "" || limited.Notes == "" {
		t.Error("the cached answer lost the release notes")
	}
}

// TestCheckReportsRateLimitWithoutCache proves that a rate limit is still an error
// when there is nothing cached to fall back to.
func TestCheckReportsRateLimitWithoutCache(t *testing.T) {
	api := &scriptedReleaseAPI{answers: []func(t *testing.T, w http.ResponseWriter, r *http.Request){
		answerRateLimit(http.StatusTooManyRequests),
	}}

	cfg := testConfig(&http.Client{Transport: &fakeRoundTripper{handler: api.handler(t)}}, t.TempDir())
	configureTest(t, cfg)

	if _, err := Check(context.Background(), ChannelCommunity); err == nil {
		t.Fatal("Check without a cache did not report the rate limit")
	}
}

// TestCheckIgnoresBrokenCache proves that a corrupt cache file does not break the
// check: it is only a cache, the answer comes from GitHub.
func TestCheckIgnoresBrokenCache(t *testing.T) {
	body := releaseDocument(t, "v2.2.9-r4")
	api := &scriptedReleaseAPI{answers: []func(t *testing.T, w http.ResponseWriter, r *http.Request){
		answerReleaseWithETag(body, `"etag-1"`),
	}}

	cacheFile := filepath.Join(t.TempDir(), "ru-update-cache.json")
	if err := os.WriteFile(cacheFile, []byte("{not json"), 0o600); err != nil {
		t.Fatalf("failed to write the broken cache: %s", err)
	}

	cfg := testConfig(&http.Client{Transport: &fakeRoundTripper{handler: api.handler(t)}}, t.TempDir())
	cfg.CacheFile = cacheFile
	configureTest(t, cfg)

	status, err := Check(context.Background(), ChannelCommunity)
	if err != nil {
		t.Fatalf("Check with a broken cache failed: %s", err)
	}
	if status.Tag != "v2.2.9-r4" {
		t.Errorf("tag = %q, want %q", status.Tag, "v2.2.9-r4")
	}
	if got := api.request(0).Header.Get("If-None-Match"); got != "" {
		t.Errorf("a conditional request was sent for a broken cache: If-None-Match = %q", got)
	}
}

// TestCheckUsesManifestWhenRateLimitedWithoutCache proves that even the very first
// check works behind an exhausted API quota: the release is then described from the
// stable manifest asset, which is a plain download and costs no API quota.
func TestCheckUsesManifestWhenRateLimitedWithoutCache(t *testing.T) {
	api := &scriptedReleaseAPI{answers: []func(t *testing.T, w http.ResponseWriter, r *http.Request){
		answerRateLimit(http.StatusForbidden),
	}}

	manifest := buildManifest(t, "2.2.9", "v2.2.9-r5", "new-zip", "new-core", true, true)
	manifest.RusManifest.ReleaseURL = "https://github.com/CoreForgeLabs/Portmaster_RUS/releases/tag/v2.2.9-r5"

	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Host == "api.github.com" {
			api.handler(t).ServeHTTP(w, r)
			return
		}
		data, err := json.Marshal(manifest)
		if err != nil {
			t.Errorf("failed to marshal the fallback manifest: %s", err)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write(data)
	})

	cfg := testConfig(&http.Client{Transport: &fakeRoundTripper{handler: handler}}, t.TempDir())
	configureTest(t, cfg)

	status, err := Check(context.Background(), ChannelCommunity)
	if err != nil {
		t.Fatalf("Check behind a rate limit failed although the manifest was available: %s", err)
	}
	if status.Tag != "v2.2.9-r5" {
		t.Errorf("tag = %q, want %q", status.Tag, "v2.2.9-r5")
	}
	if status.AvailableVersion != "2.2.9-r5" {
		t.Errorf("available version = %q, want %q", status.AvailableVersion, "2.2.9-r5")
	}
	if !status.Stale {
		t.Error("the manifest answer is not marked stale")
	}
	if status.ManifestURL != DefaultFallbackManifestURL {
		t.Errorf("manifest URL = %q, want %q", status.ManifestURL, DefaultFallbackManifestURL)
	}
	if len(status.Assets) == 0 {
		t.Error("the manifest answer has no assets, the installer cannot work with it")
	}
	if status.ReleaseURL == "" {
		t.Error("the manifest answer lost the release URL")
	}
}
