package community

// Tests of the "exhausted GitHub quota" behaviour of the community channel.
//
// GitHub allows 60 anonymous API requests per hour per address, and a shared
// address (office NAT, carrier-grade NAT, VPN exit) burns that quota within
// minutes. The channel must stay useful in that situation: the last known release
// is reported with stale=true and a human readable reason instead of an error,
// and only a check without anything cached fails - with the hint when to retry.

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"
)

// answerRateLimitWithReset answers like GitHub does when the quota is exhausted.
func answerRateLimitWithReset(status int, reset time.Time) func(t *testing.T, w http.ResponseWriter, r *http.Request) {
	return func(t *testing.T, w http.ResponseWriter, r *http.Request) {
		t.Helper()

		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("X-RateLimit-Remaining", "0")
		w.Header().Set("X-RateLimit-Reset", strconv.FormatInt(reset.Unix(), 10))
		w.WriteHeader(status)
		_, _ = w.Write([]byte(`{"message":"API rate limit exceeded for 78.40.209.163."}`))
	}
}

// failingRoundTripper fails every request on the transport level: no DNS, no
// route, TLS failure or a timeout.
type failingRoundTripper struct {
	err error
}

func (rt *failingRoundTripper) RoundTrip(*http.Request) (*http.Response, error) {
	return nil, rt.err
}

// TestRateLimitReportsCachedReleaseAsStale covers the main promise: a rate
// limited check answers with the last known release, marked stale, and does not
// fail. checkedAt keeps the time of the last successful check, not the time of the
// failed attempt.
func TestRateLimitReportsCachedReleaseAsStale(t *testing.T) {
	for _, statusCode := range []int{http.StatusForbidden, http.StatusTooManyRequests} {
		t.Run(fmt.Sprintf("http_%d", statusCode), func(t *testing.T) {
			body := releaseDocument(t, "v2.2.9-r4")
			reset := time.Now().Add(37 * time.Minute).UTC().Truncate(time.Second)
			api := &scriptedReleaseAPI{answers: []func(t *testing.T, w http.ResponseWriter, r *http.Request){
				answerReleaseWithETag(body, `"etag-1"`),
				answerRateLimitWithReset(statusCode, reset),
			}}

			cfg := testConfig(&http.Client{Transport: &fakeRoundTripper{handler: api.handler(t)}}, t.TempDir())
			cfg.CacheFile = filepath.Join(t.TempDir(), "ru-update-cache.json")
			configureTest(t, cfg)

			fresh, err := Check(context.Background(), ChannelCommunity)
			if err != nil {
				t.Fatalf("first Check failed: %s", err)
			}
			if fresh.Stale {
				t.Error("the fresh answer is marked stale")
			}
			if fresh.LastError != "" {
				t.Errorf("the fresh answer carries an error: %q", fresh.LastError)
			}

			cache := loadReleaseCache(cfg.CacheFile)
			if cache == nil {
				t.Fatal("the release document was not cached")
			}

			stale, err := Check(context.Background(), ChannelCommunity)
			if err != nil {
				t.Fatalf("the rate limited Check failed instead of using the cache: %s", err)
			}
			if !stale.Stale {
				t.Error("the cached answer is not marked stale")
			}
			if stale.Tag != "v2.2.9-r4" || stale.AvailableVersion != "2.2.9-r4" {
				t.Errorf("tag/version = %q/%q, want %q/%q",
					stale.Tag, stale.AvailableVersion, "v2.2.9-r4", "2.2.9-r4")
			}
			if stale.CurrentVersion != "2.2.9" || !stale.IsNewer {
				t.Errorf("current version/newer = %q/%t, want %q/true",
					stale.CurrentVersion, stale.IsNewer, "2.2.9")
			}
			if stale.ReleaseURL == "" || stale.Notes == "" {
				t.Error("the cached answer lost the release notes")
			}
			if !strings.Contains(strings.ToLower(stale.LastError), "rate limit") {
				t.Errorf("lastError = %q, want the rate limit reason", stale.LastError)
			}
			if strings.Contains(stale.LastError, "unexpected status code") {
				t.Errorf("lastError = %q, want a human readable reason", stale.LastError)
			}
			if !stale.CheckedAt.Equal(cache.FetchedAt) {
				t.Errorf("checkedAt = %s, want the time of the last successful check %s",
					stale.CheckedAt, cache.FetchedAt)
			}

			// The GET endpoint reports the same state without another request.
			requests := api.requestCount()
			current, err := CurrentStatus(ChannelCommunity)
			if err != nil {
				t.Fatalf("CurrentStatus failed: %s", err)
			}
			if !current.Stale || current.LastError != stale.LastError || !current.CheckedAt.Equal(stale.CheckedAt) {
				t.Errorf("CurrentStatus = %+v, want the stale fields of %+v", current, stale)
			}
			if current.AvailableVersion != stale.AvailableVersion {
				t.Errorf("CurrentStatus version = %q, want %q", current.AvailableVersion, stale.AvailableVersion)
			}
			if got := api.requestCount(); got != requests {
				t.Errorf("CurrentStatus performed %d request(s), want none", got-requests)
			}
		})
	}
}

// TestRateLimitWithoutCacheReturnsRetryHint covers a check without anything
// cached: it fails, but with a dedicated error that names the rate limit and the
// moment the quota is refilled, so that the API can answer 503.
func TestRateLimitWithoutCacheReturnsRetryHint(t *testing.T) {
	reset := time.Now().Add(42 * time.Minute).UTC().Truncate(time.Second)
	api := &scriptedReleaseAPI{answers: []func(t *testing.T, w http.ResponseWriter, r *http.Request){
		answerRateLimitWithReset(http.StatusTooManyRequests, reset),
	}}

	cfg := testConfig(&http.Client{Transport: &fakeRoundTripper{handler: api.handler(t)}}, t.TempDir())
	configureTest(t, cfg)

	status, err := Check(context.Background(), ChannelCommunity)
	if err == nil {
		t.Fatalf("Check without a cache returned %+v, want a rate limit error", status)
	}
	if !errors.Is(err, ErrRateLimited) {
		t.Fatalf("Check returned %q, want ErrRateLimited", err)
	}
	message := err.Error()
	if !strings.Contains(strings.ToLower(message), "rate limit") {
		t.Errorf("error %q does not name the rate limit", message)
	}
	if !strings.Contains(message, reset.Format(time.RFC3339)) {
		t.Errorf("error %q does not say when to retry (%s)", message, reset.Format(time.RFC3339))
	}
	if !strings.Contains(message, "retry after") {
		t.Errorf("error %q has no retry hint", message)
	}
}

// TestSuccessfulCheckClearsStale proves that the stale marks are not sticky: a
// successful check replaces them with a fresh answer.
func TestSuccessfulCheckClearsStale(t *testing.T) {
	body := releaseDocument(t, "v2.2.9-r4")
	api := &scriptedReleaseAPI{answers: []func(t *testing.T, w http.ResponseWriter, r *http.Request){
		answerReleaseWithETag(body, `"etag-1"`),
		answerRateLimit(http.StatusForbidden),
		answerReleaseWithETag(body, `"etag-2"`),
	}}

	cfg := testConfig(&http.Client{Transport: &fakeRoundTripper{handler: api.handler(t)}}, t.TempDir())
	cfg.CacheFile = filepath.Join(t.TempDir(), "ru-update-cache.json")
	configureTest(t, cfg)

	if _, err := Check(context.Background(), ChannelCommunity); err != nil {
		t.Fatalf("first Check failed: %s", err)
	}
	stale, err := Check(context.Background(), ChannelCommunity)
	if err != nil {
		t.Fatalf("the rate limited Check failed: %s", err)
	}
	if !stale.Stale || stale.LastError == "" {
		t.Fatalf("the second answer is not stale: %+v", stale)
	}

	recovered, err := Check(context.Background(), ChannelCommunity)
	if err != nil {
		t.Fatalf("the recovered Check failed: %s", err)
	}
	if recovered.Stale {
		t.Error("the answer after a successful check is still marked stale")
	}
	if recovered.LastError != "" {
		t.Errorf("lastError = %q after a successful check, want it cleared", recovered.LastError)
	}
	if recovered.CheckedAt.Before(stale.CheckedAt) {
		t.Errorf("checkedAt = %s, want a time after %s", recovered.CheckedAt, stale.CheckedAt)
	}

	current, err := CurrentStatus(ChannelCommunity)
	if err != nil {
		t.Fatalf("CurrentStatus failed: %s", err)
	}
	if current.Stale || current.LastError != "" {
		t.Errorf("CurrentStatus = %+v after a successful check, want no stale marks", current)
	}
}

// TestNetworkFailureUsesCachedRelease proves that the fallback is not limited to
// HTTP rate limit answers: an unreachable GitHub also reports the last known
// release, marked stale.
func TestNetworkFailureUsesCachedRelease(t *testing.T) {
	body := releaseDocument(t, "v2.2.9-r4")
	api := &scriptedReleaseAPI{answers: []func(t *testing.T, w http.ResponseWriter, r *http.Request){
		answerReleaseWithETag(body, `"etag-1"`),
	}}

	cacheFile := filepath.Join(t.TempDir(), "ru-update-cache.json")
	cfg := testConfig(&http.Client{Transport: &fakeRoundTripper{handler: api.handler(t)}}, t.TempDir())
	cfg.CacheFile = cacheFile
	configureTest(t, cfg)

	if _, err := Check(context.Background(), ChannelCommunity); err != nil {
		t.Fatalf("first Check failed: %s", err)
	}

	offlineCfg := testConfig(&http.Client{
		Transport: &failingRoundTripper{err: errors.New("dial tcp: no route to host")},
	}, t.TempDir())
	offlineCfg.CacheFile = cacheFile
	configureTest(t, offlineCfg)

	stale, err := Check(context.Background(), ChannelCommunity)
	if err != nil {
		t.Fatalf("Check with an unreachable GitHub failed instead of using the cache: %s", err)
	}
	if !stale.Stale {
		t.Error("the answer from the cache is not marked stale")
	}
	if stale.Tag != "v2.2.9-r4" {
		t.Errorf("tag = %q, want the cached %q", stale.Tag, "v2.2.9-r4")
	}
	if !strings.Contains(stale.LastError, "no route to host") {
		t.Errorf("lastError = %q, want the transport failure", stale.LastError)
	}
}

// TestCurrentStatusWithoutCheckIsStale covers the first GET before any check: the
// release fields stay empty, but the answer is honest about it.
func TestCurrentStatusWithoutCheckIsStale(t *testing.T) {
	configureTest(t, testConfig(newTestAPI(t, nil, serverOptions{}), t.TempDir()))

	status, err := CurrentStatus(ChannelCommunity)
	if err != nil {
		t.Fatalf("CurrentStatus failed: %s", err)
	}
	if status.Channel != ChannelCommunity || status.CurrentVersion != "2.2.9" {
		t.Errorf("status = %+v, want channel and current version", status)
	}
	if status.AvailableVersion != "" || status.Tag != "" {
		t.Errorf("status = %+v, want no release information", status)
	}
	if !status.Stale {
		t.Error("status without any check is not marked stale")
	}
	if !status.CheckedAt.IsZero() {
		t.Errorf("checkedAt = %s, want zero", status.CheckedAt)
	}
}

// TestStatusJSONCarriesStaleFields pins the JSON contract the UI reads:
// "stale" is always present, "lastError" only when the answer is stale, and the
// fields the UI already used keep their names.
func TestStatusJSONCarriesStaleFields(t *testing.T) {
	fresh, err := json.Marshal(&Status{
		Channel:          ChannelCommunity,
		CurrentVersion:   "2.2.9",
		AvailableVersion: "2.2.9-r4",
		Tag:              "v2.2.9-r4",
		IsNewer:          true,
	})
	if err != nil {
		t.Fatalf("failed to marshal a fresh status: %s", err)
	}
	for _, field := range []string{
		`"stale":false`,
		`"channel":"community"`,
		`"currentVersion":"2.2.9"`,
		`"availableVersion":"2.2.9-r4"`,
		`"tag":"v2.2.9-r4"`,
		`"isNewer":true`,
	} {
		if !strings.Contains(string(fresh), field) {
			t.Errorf("fresh status JSON is missing %s: %s", field, fresh)
		}
	}
	if strings.Contains(string(fresh), "lastError") {
		t.Errorf("fresh status JSON carries lastError: %s", fresh)
	}

	stale, err := json.Marshal(&Status{
		Channel:   ChannelCommunity,
		Stale:     true,
		CheckedAt: time.Date(2026, 12, 2, 0, 0, 0, 0, time.UTC),
		LastError: "GitHub API rate limit exceeded (HTTP 403)",
	})
	if err != nil {
		t.Fatalf("failed to marshal a stale status: %s", err)
	}
	for _, field := range []string{
		`"stale":true`,
		`"lastError":"GitHub API rate limit exceeded (HTTP 403)"`,
		`"checkedAt":"2026-12-02T00:00:00Z"`,
	} {
		if !strings.Contains(string(stale), field) {
			t.Errorf("stale status JSON is missing %s: %s", field, stale)
		}
	}
}
