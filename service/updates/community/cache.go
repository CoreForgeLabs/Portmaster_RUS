package community

// GitHub allows 60 unauthenticated API requests per hour per address, and a shared
// address (office NAT, ISP carrier-grade NAT, VPN exit) burns that quota within
// minutes. The check then failed with "API rate limit exceeded" and the user could
// not even see the notes of the release he was about to install, although the
// answer was known from the previous check a minute ago.
//
// Two measures keep the channel usable:
//
//  1. conditional requests: the release document is cached together with its ETag
//     and sent back as If-None-Match. GitHub answers 304 Not Modified, which does
//     not count against the rate limit.
//  2. fallback: when GitHub still answers 403/429, the cached document is used
//     instead of failing, and Status.Stale marks the answer as cached.
//
// The cache only holds the GitHub release document. Nothing is trusted because it
// was cached: the ETag re-validates it, and the files themselves are still checked
// against the SHA-256 sums of the release manifest before anything is installed.

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// releaseCacheFile is the on-disk form of the cached release document.
type releaseCacheFile struct {
	ETag      string          `json:"etag,omitempty"`
	FetchedAt time.Time       `json:"fetchedAt"`
	Body      json.RawMessage `json:"body"`
}

// apiStatusError is an unexpected answer of the release API. rateLimited marks the
// answers that only mean "too many requests", where the cached document is still
// good: 429 always, and 403 when GitHub says so in the body or in the headers.
type apiStatusError struct {
	statusCode  int
	body        string
	rateLimited bool
}

func (e *apiStatusError) Error() string {
	return fmt.Sprintf("unexpected status code %d: %s", e.statusCode, e.body)
}

// loadReleaseCache reads the cached release document. A missing or broken cache is
// not an error: it just means the next check has to ask GitHub unconditionally.
func loadReleaseCache(path string) *releaseCacheFile {
	if path == "" {
		return nil
	}

	data, err := os.ReadFile(path)
	if err != nil {
		return nil
	}

	cache := new(releaseCacheFile)
	if err := json.Unmarshal(data, cache); err != nil {
		return nil
	}
	if len(cache.Body) == 0 || !json.Valid(cache.Body) {
		return nil
	}

	return cache
}

// save writes the cache atomically, so that a crash cannot leave half a document
// behind. Failures are ignored on purpose: a read-only data directory must not
// break the update check.
func (c *releaseCacheFile) save(path string) {
	if c == nil || path == "" {
		return
	}

	data, err := json.Marshal(c)
	if err != nil {
		return
	}
	if dir := filepath.Dir(path); dir != "" {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return
		}
	}

	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, data, 0o644); err != nil {
		return
	}
	if err := os.Rename(tmp, path); err != nil {
		_ = os.Remove(tmp)
	}
}

// requestReleaseDocument performs the conditional request for the release
// document. notModified reports a 304 answer, which means the cached document is
// still the current one.
func requestReleaseDocument(
	ctx context.Context,
	cfg Config,
	cache *releaseCacheFile,
) (body []byte, etag string, notModified bool, err error) {
	if err := validateDownloadURL(cfg.ReleaseAPIURL, cfg.AllowedHosts); err != nil {
		return nil, "", false, err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, cfg.ReleaseAPIURL, http.NoBody)
	if err != nil {
		return nil, "", false, fmt.Errorf("failed to create request: %w", err)
	}
	req.Header.Set("User-Agent", cfg.UserAgent)
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("X-GitHub-Api-Version", "2022-11-28")
	if cache != nil && cache.ETag != "" {
		req.Header.Set("If-None-Match", cache.ETag)
	}

	resp, err := cfg.client().Do(req)
	if err != nil {
		return nil, "", false, fmt.Errorf("request failed: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	switch resp.StatusCode {
	case http.StatusNotModified:
		etag := ""
		if cache != nil {
			etag = cache.ETag
		}
		return nil, etag, true, nil

	case http.StatusOK:
		data, err := io.ReadAll(io.LimitReader(resp.Body, maxAPIResponseSize+1))
		if err != nil {
			return nil, "", false, fmt.Errorf("failed to read response: %w", err)
		}
		if int64(len(data)) > maxAPIResponseSize {
			return nil, "", false, fmt.Errorf("response exceeds the limit of %d bytes", maxAPIResponseSize)
		}
		return data, resp.Header.Get("ETag"), false, nil

	default:
		body := readErrorBody(resp.Body)
		return nil, "", false, &apiStatusError{
			statusCode:  resp.StatusCode,
			body:        body,
			rateLimited: isRateLimitAnswer(resp.StatusCode, resp.Header.Get("X-RateLimit-Remaining"), body),
		}
	}
}

// isRateLimitAnswer reports whether the answer only means "too many requests".
func isRateLimitAnswer(statusCode int, rateLimitRemaining, body string) bool {
	if statusCode == http.StatusTooManyRequests {
		return true
	}
	if statusCode != http.StatusForbidden {
		return false
	}
	if rateLimitRemaining == "0" {
		return true
	}

	return strings.Contains(strings.ToLower(body), "rate limit")
}

// cachedRelease parses the cached release document.
func cachedRelease(cache *releaseCacheFile) (*Release, error) {
	if cache == nil || len(cache.Body) == 0 {
		return nil, errors.New("no cached release, nothing to fall back to")
	}

	release := new(Release)
	if err := json.Unmarshal(cache.Body, release); err != nil {
		return nil, fmt.Errorf("failed to parse the cached release: %w", err)
	}
	if release.TagName == "" {
		return nil, errors.New("cached release has no tag")
	}

	return release, nil
}
