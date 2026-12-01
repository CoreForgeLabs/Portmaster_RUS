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
	"strconv"
	"strings"
	"time"
)

// releaseCacheFile is the on-disk form of the cached release document.
type releaseCacheFile struct {
	ETag      string          `json:"etag,omitempty"`
	FetchedAt time.Time       `json:"fetchedAt"`
	Body      json.RawMessage `json:"body"`
}

var (
	// ErrRateLimited means that the GitHub API refused the check because the
	// anonymous quota of this address is exhausted and there is nothing cached
	// to report instead. The API layer maps it to HTTP 503.
	ErrRateLimited = errors.New("community updates: github api rate limit exceeded")
	// ErrNetwork marks a check that got no answer from GitHub at all: no DNS, no
	// route, a TLS failure or a timeout. The cached release is used instead.
	ErrNetwork = errors.New("community updates: github request failed")
)

// apiStatusError is an unexpected answer of the release API. rateLimited marks the
// answers that only mean "too many requests", where the cached document is still
// good: 429 always, and 403 when GitHub says so in the body or in the headers.
// resetAt is the moment the quota is refilled, when GitHub announced it.
type apiStatusError struct {
	statusCode  int
	body        string
	rateLimited bool
	resetAt     time.Time
}

func (e *apiStatusError) Error() string {
	return fmt.Sprintf("unexpected status code %d: %s", e.statusCode, e.body)
}

// rateLimitMessage is the human readable reason of a rate limited answer. It is
// used as Status.LastError, so it must not be a developer message.
func (e *apiStatusError) rateLimitMessage() string {
	msg := fmt.Sprintf(
		"GitHub API rate limit exceeded (HTTP %d), the anonymous quota of this address is exhausted",
		e.statusCode,
	)
	if e.resetAt.IsZero() {
		return msg
	}
	return fmt.Sprintf("%s, the quota refills at %s", msg, e.resetAt.UTC().Format(time.RFC3339))
}

// retryHint tells the user when the check may be repeated.
func (e *apiStatusError) retryHint() string {
	if e.resetAt.IsZero() {
		return "retry in an hour, the anonymous quota allows 60 requests per hour"
	}
	if !e.resetAt.After(time.Now()) {
		return "retry now, the quota should be refilled"
	}
	wait := time.Until(e.resetAt).Round(time.Second)
	return fmt.Sprintf("retry after %s (in %s)", e.resetAt.UTC().Format(time.RFC3339), wait)
}

// rateLimitError is the error of a check that hit the GitHub rate limit while
// nothing was cached to report instead.
func rateLimitError(statusErr *apiStatusError) error {
	return fmt.Errorf("%w: %s; %s", ErrRateLimited, statusErr.rateLimitMessage(), statusErr.retryHint())
}

// parseRateLimitReset reads the unix timestamp of the X-RateLimit-Reset header.
func parseRateLimitReset(header string) time.Time {
	if header == "" {
		return time.Time{}
	}
	seconds, err := strconv.ParseInt(strings.TrimSpace(header), 10, 64)
	if err != nil || seconds <= 0 {
		return time.Time{}
	}
	return time.Unix(seconds, 0).UTC()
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
		// Both causes are kept: ErrNetwork lets the caller fall back to the
		// cached release, the inner error names the actual transport problem.
		return nil, "", false, fmt.Errorf("%w: %w", ErrNetwork, err)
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
			resetAt:     parseRateLimitReset(resp.Header.Get("X-RateLimit-Reset")),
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

// cachedRelease parses the cached release document. fetchedAt is the time of the
// last successful check that wrote the cache, which is what a stale answer has to
// report as its CheckedAt.
func cachedRelease(cache *releaseCacheFile) (release *Release, fetchedAt time.Time, err error) {
	if cache == nil || len(cache.Body) == 0 {
		return nil, time.Time{}, errors.New("no cached release, nothing to fall back to")
	}

	release = new(Release)
	if err := json.Unmarshal(cache.Body, release); err != nil {
		return nil, time.Time{}, fmt.Errorf("failed to parse the cached release: %w", err)
	}
	if release.TagName == "" {
		return nil, time.Time{}, errors.New("cached release has no tag")
	}

	return release, cache.FetchedAt, nil
}
