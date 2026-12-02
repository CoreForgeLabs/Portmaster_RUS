// Package community implements the community update channel of the Portmaster
// RUS fork.
//
// The official updater replaces every file of the binary directory with the
// contents of a signed index from updates.safing.io. That would replace the
// localized UI and the localized core with upstream builds and would delete the
// extra files of this fork.
//
// The community channel therefore does not reuse that index. It reads the
// release information of CoreForgeLabs/Portmaster_RUS from the GitHub API,
// verifies the SHA-256 sums published in the release manifest and replaces
// exactly two files: portmaster.zip and portmaster-core.exe. Every other file
// in the binary directory is untouched.
package community

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/safing/portmaster/base/info"
	"github.com/safing/portmaster/base/log"
)

// Update channels.
const (
	// ChannelCommunity is our own update channel (default).
	ChannelCommunity = "community"
	// ChannelOfficial disables this package completely; the official updater
	// takes care of updates again.
	ChannelOfficial = "official"
	// ChannelOff disables update checks entirely.
	ChannelOff = "off"
)

// Repository and API defaults.
const (
	// RepositoryOwner is the GitHub owner of the community releases.
	RepositoryOwner = "CoreForgeLabs"
	// RepositoryName is the GitHub repository of the community releases.
	RepositoryName = "Portmaster_RUS"
	// DefaultReleaseAPIURL returns the latest release of the repository.
	DefaultReleaseAPIURL = "https://api.github.com/repos/" + RepositoryOwner + "/" + RepositoryName + "/releases/latest"
	// DefaultUserAgent is sent with every request; the GitHub API rejects
	// requests without a User-Agent.
	DefaultUserAgent = "PortmasterRUS-CommunityUpdater/1.0"
	// DefaultBackupDirName is the name of the backup directory below the data
	// directory (C:\ProgramData\Portmaster on Windows).
	DefaultBackupDirName = "ru-backup"

	// MaxManifestVersion is the highest supported manifest schema version.
	MaxManifestVersion = 1

	// Limits for downloads.
	maxAPIResponseSize = 1 << 20   // 1 MiB
	maxManifestSize    = 2 << 20   // 2 MiB
	maxArtifactSize    = 256 << 20 // 256 MiB

	// DefaultTimeout is the default budget of the short operations: the release
	// check and the manifest. It must never cover an artifact download.
	DefaultTimeout = 2 * time.Minute

	// DefaultDownloadTimeout is the default budget of a single artifact
	// download. The artifacts of a release are ~46 MB (44 MB core + 1.7 MB
	// zip), which needs a sustained ~3 Mbit/s within two minutes - slower lines
	// could not install an update at all. Twenty minutes cover ~0.3 Mbit/s.
	DefaultDownloadTimeout = 20 * time.Minute

	// maxRedirects is the number of redirects a download may follow. GitHub
	// answers a release asset with a redirect to release-assets.githubusercontent.com.
	maxRedirects = 10

	// DefaultFallbackManifestURL is the stable manifest alias of the latest
	// release. It is a plain asset download, not an API call, so it does not
	// consume the GitHub API quota (60 anonymous requests per hour per address).
	DefaultFallbackManifestURL = "https://github.com/CoreForgeLabs/Portmaster_RUS/releases/latest/download/manifest.json"
)

// DefaultAllowedHosts are the hosts a community update may be downloaded from.
// All of them are GitHub owned: release assets are served from github.com and
// redirected to objects.githubusercontent.com.
var DefaultAllowedHosts = []string{
	"github.com",
	"api.github.com",
	"objects.githubusercontent.com",
	"release-assets.githubusercontent.com",
	"raw.githubusercontent.com",
}

// Config configures the community update channel.
type Config struct {
	// BinDir is the binary directory (C:\Program Files\Portmaster).
	BinDir string
	// DataDir is the data directory of the core (C:\ProgramData\Portmaster).
	// The installation lock lives here and never in BinDir, which an installation
	// replaces. When it is empty, it is derived from CacheFile and BackupDir.
	DataDir string
	// BackupDir is where previous versions are kept
	// (C:\ProgramData\Portmaster\ru-backup).
	BackupDir string
	// CacheFile stores the last release document and its ETag. It is optional:
	// without it every check is a plain request, and GitHub rate limits are
	// reported as errors instead of falling back to the last known release.
	CacheFile string
	// ReleaseAPIURL is the GitHub API endpoint of the latest release.
	ReleaseAPIURL string
	// FallbackManifestURL is the stable manifest alias of the latest release. When
	// the API is rate limited and nothing is cached yet, the release is described
	// from this manifest instead, so that a first-time check still works. Optional.
	FallbackManifestURL string
	// CurrentVersion is the version of the running core. Defaults to the
	// version of this build.
	CurrentVersion string
	// UserAgent is sent with every request.
	UserAgent string
	// AllowedHosts limits the hosts update files may be downloaded from.
	AllowedHosts []string
	// Timeout is the budget of a short operation: the release check and the
	// manifest download.
	Timeout time.Duration
	// DownloadTimeout is the budget of a single artifact download. It is
	// separate from Timeout, because an artifact is tens of megabytes and a slow
	// line must still be able to install the update.
	DownloadTimeout time.Duration
	// HTTPClient may be set to use a custom HTTP client.
	HTTPClient *http.Client
}

var (
	configLock sync.Mutex
	config     Config

	// sharedTransport is the transport of the default clients. It carries no
	// overall timeout: every request has a deadline in its context, and an
	// http.Client.Timeout would also cover the body - which is exactly how a
	// slow but working download used to fail.
	sharedTransport = newSharedTransport()

	statusLock sync.Mutex
	lastStatus *Status
)

// Configure applies the given configuration. Zero values are replaced with
// defaults, so that the caller only has to set the directories.
func Configure(cfg Config) error {
	if cfg.ReleaseAPIURL == "" {
		cfg.ReleaseAPIURL = DefaultReleaseAPIURL
	}
	if cfg.FallbackManifestURL == "" {
		cfg.FallbackManifestURL = DefaultFallbackManifestURL
	}
	if cfg.UserAgent == "" {
		cfg.UserAgent = DefaultUserAgent
	}
	if cfg.CurrentVersion == "" {
		cfg.CurrentVersion = info.VersionNumber()
	}
	if len(cfg.AllowedHosts) == 0 {
		cfg.AllowedHosts = append([]string(nil), DefaultAllowedHosts...)
	}
	if cfg.Timeout <= 0 {
		cfg.Timeout = DefaultTimeout
	}
	if cfg.DownloadTimeout <= 0 {
		cfg.DownloadTimeout = DefaultDownloadTimeout
	}
	// The backup directory has exactly one source: the caller. Deriving a
	// default here as well (C:\ProgramData\Portmaster\ru-backup) would be a
	// second source of truth about where the rollback files live, so a missing
	// directory is reported by Install - the only operation that needs one.

	configLock.Lock()
	config = cfg
	configLock.Unlock()

	return nil
}

// CurrentConfig returns a copy of the active configuration.
func CurrentConfig() Config {
	configLock.Lock()
	defer configLock.Unlock()

	cfg := config
	cfg.AllowedHosts = append([]string(nil), cfg.AllowedHosts...)
	return cfg
}

// Release is a GitHub release.
type Release struct {
	TagName     string         `json:"tag_name"`
	Name        string         `json:"name"`
	HTMLURL     string         `json:"html_url"`
	Body        string         `json:"body"`
	Draft       bool           `json:"draft"`
	Prerelease  bool           `json:"prerelease"`
	PublishedAt time.Time      `json:"published_at"`
	Assets      []ReleaseAsset `json:"assets"`
}

// ReleaseAsset is an asset of a GitHub release.
type ReleaseAsset struct {
	Name string `json:"name"`
	URL  string `json:"browser_download_url"`
	Size int64  `json:"size"`
}

// AssetInfo is the asset information returned to the UI.
type AssetInfo struct {
	Name string `json:"name"`
	Size int64  `json:"size"`
	URL  string `json:"url"`
}

// Status is the state of the community update channel.
type Status struct {
	Channel          string      `json:"channel"`
	CurrentVersion   string      `json:"currentVersion"`
	AvailableVersion string      `json:"availableVersion"`
	InstalledVersion string      `json:"installedVersion,omitempty"`
	Tag              string      `json:"tag"`
	IsNewer          bool        `json:"isNewer"`
	ReleaseURL       string      `json:"releaseUrl"`
	Notes            string      `json:"notes"`
	PublishedAt      time.Time   `json:"publishedAt,omitempty"`
	ManifestURL      string      `json:"manifestUrl,omitempty"`
	Assets           []AssetInfo `json:"assets,omitempty"`
	// Stale marks an answer that reports the last known release instead of a
	// freshly checked one, because GitHub rate limited the check (or was not
	// reachable at all). It is not an error: the release is simply the last one
	// we know of, and LastError says why it could not be confirmed.
	Stale bool `json:"stale"`
	// CheckedAt is the time of the last successful check that produced this
	// data. For a stale answer it is the time the cached release was fetched,
	// so the UI can show how old the shown version is.
	CheckedAt time.Time `json:"checkedAt,omitempty"`
	// LastError is the human readable reason why this answer is stale. It is
	// empty for a fresh answer.
	LastError string `json:"lastError,omitempty"`
	// StaleRateLimited tells why the answer is stale: the GitHub API quota of
	// this address is exhausted. It is a field and not a substring of LastError,
	// so that rewording the message cannot silently change the behaviour.
	StaleRateLimited bool `json:"staleRateLimited,omitempty"`
}

// CurrentStatus returns the last known state of the community channel without
// performing a network request.
func CurrentStatus(channel string) (*Status, error) {
	if channel != ChannelCommunity {
		return nil, fmt.Errorf("%w: %q", ErrNotCommunityChannel, channel)
	}

	statusLock.Lock()
	defer statusLock.Unlock()

	cfg := CurrentConfig()
	if lastStatus == nil {
		// Nothing has been checked yet: there is no release information at all,
		// so the answer is marked stale and the release fields stay empty. The
		// UI still gets channel and current version and does not have to treat
		// the missing data as an error.
		return &Status{
			Channel:        channel,
			CurrentVersion: cfg.CurrentVersion,
			Stale:          true,
		}, nil
	}

	status := *lastStatus
	status.Assets = append([]AssetInfo(nil), lastStatus.Assets...)
	return &status, nil
}

// Check queries the latest community release and returns the result. It fails
// if the configured channel is not the community channel.
func Check(ctx context.Context, channel string) (*Status, error) {
	return checkWithConfig(ctx, channel, CurrentConfig())
}

// checkWithConfig is Check against an explicit configuration. Installation uses it
// with the cache turned off: a conditional request (If-None-Match) can be answered
// with 304 by a stale CDN edge right after a release is published, and installing
// from that answer would bring an older build than the one the user asked for.
func checkWithConfig(ctx context.Context, channel string, cfg Config) (*Status, error) {
	if channel != ChannelCommunity {
		return nil, fmt.Errorf("%w: %q", ErrNotCommunityChannel, channel)
	}

	if cfg.ReleaseAPIURL == "" {
		return nil, errors.New("community updates: no release API URL configured")
	}

	checkCtx, cancel := context.WithTimeout(ctx, cfg.Timeout)
	defer cancel()

	fetched, err := fetchRelease(checkCtx, cfg)
	if err != nil {
		return nil, err
	}
	release := fetched.release

	remote, err := ParseVersion(release.TagName)
	if err != nil {
		return nil, fmt.Errorf("community updates: unsupported release tag: %w", err)
	}

	status := &Status{
		Channel:          channel,
		CurrentVersion:   cfg.CurrentVersion,
		AvailableVersion: remote.String(),
		Tag:              release.TagName,
		ReleaseURL:       release.HTMLURL,
		Notes:            release.Body,
		PublishedAt:      release.PublishedAt,
		Stale:            fetched.stale,
		CheckedAt:        fetched.checkedAt,
		LastError:        fetched.lastError,
		StaleRateLimited: fetched.rateLimited,
	}

	// Compare with the running version. A build without a parseable version
	// (a development build) is always older than any release.
	current, err := ParseVersion(cfg.CurrentVersion)
	if err != nil {
		log.Warningf("community updates: current version %q is not comparable: %s", cfg.CurrentVersion, err)
		status.IsNewer = true
	} else {
		status.IsNewer = remote.IsNewerThan(current)
	}

	for _, asset := range release.Assets {
		status.Assets = append(status.Assets, AssetInfo{
			Name: asset.Name,
			Size: asset.Size,
			URL:  asset.URL,
		})
	}
	status.ManifestURL = findManifestAsset(release)

	statusLock.Lock()
	lastStatus = status
	statusLock.Unlock()

	log.Infof(
		"community updates: latest release is %s (current %s, newer: %t)",
		remote.String(), cfg.CurrentVersion, status.IsNewer,
	)

	copied := *status
	copied.Assets = append([]AssetInfo(nil), status.Assets...)
	return &copied, nil
}

// findManifestAsset returns the URL of the release manifest.
//
// The publisher uploads the same manifest under three names
// (scripts/publish-release.ps1): "manifest-<upstream version>.json",
// the stable alias "manifest.json" and "channel-<channel>.json". The version in
// the first name is the upstream version ("2.2.9"), not the release tag with the
// RUS revision ("v2.2.9-r11"): looking the asset up by tag never matched, which
// made the installer depend on the alias.
//
// The names are tried in exactly that order. "manifest-<tag>.json" is kept as a
// legacy fallback for releases of an older publisher, and any "manifest-*.json"
// is the last resort before giving up.
func findManifestAsset(release *Release) string {
	if release == nil {
		return ""
	}

	var versionName string
	if version, err := ParseVersion(release.TagName); err == nil && version.Number != nil {
		versionName = "manifest-" + version.Number.String() + ".json"
	}
	tagName := ""
	if tag := strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(release.TagName), "v")); tag != "" {
		tagName = "manifest-" + tag + ".json"
	}

	// First the exact names, in the documented order.
	for _, name := range []string{versionName, "manifest.json", tagName} {
		if name == "" {
			continue
		}
		for _, asset := range release.Assets {
			if strings.EqualFold(asset.Name, name) {
				return asset.URL
			}
		}
	}

	// Then the channel document of the release, then any other manifest.
	for _, prefix := range []string{"channel-", "manifest-"} {
		for _, asset := range release.Assets {
			name := strings.ToLower(asset.Name)
			if strings.HasPrefix(name, prefix) && strings.HasSuffix(name, ".json") {
				return asset.URL
			}
		}
	}

	return ""
}

// fetchResult is the outcome of a release query: the release document plus the
// metadata that tells the caller whether it is fresh.
type fetchResult struct {
	// release is the release document, either fetched now or cached.
	release *Release
	// stale reports that the release comes from the cache or from the fallback
	// manifest, because the request to the GitHub API failed.
	stale bool
	// checkedAt is the time of the last successful check: now for a fresh
	// answer, the fetch time of the cache file for a stale one.
	checkedAt time.Time
	// lastError is the human readable reason of a stale answer.
	lastError string
	// rateLimited reports that the answer is stale because the GitHub API quota
	// of this address is exhausted.
	rateLimited bool
}

// fetchRelease returns the latest release document.
//
// The request is conditional: the previous document and its ETag are sent back as
// If-None-Match, so a repeated check usually costs nothing (GitHub does not count
// 304 answers against the rate limit). When GitHub still rate limits the request
// (403/429, which happens quickly behind a shared address) or is not reachable at
// all, the last cached document is used instead of turning the check into an
// error: the user asked for the newest release we know of, not for a network
// diagnosis. Such an answer is marked stale and carries the reason in lastError.
func fetchRelease(ctx context.Context, cfg Config) (*fetchResult, error) {
	cache := loadReleaseCache(cfg.CacheFile)

	body, etag, notModified, err := requestReleaseDocument(ctx, cfg, cache)
	if notModified {
		cached, _, cachedErr := cachedRelease(cache)
		if cachedErr != nil {
			return nil, fmt.Errorf("community updates: %w", cachedErr)
		}
		return &fetchResult{release: cached, checkedAt: time.Now().UTC()}, nil
	}
	if err != nil {
		var statusErr *apiStatusError
		rateLimited := errors.As(err, &statusErr) && statusErr.rateLimited
		networkFailure := errors.Is(err, ErrNetwork)

		// The cached document is the best answer available: it carries the tag,
		// the notes, the assets and the manifest link of the last successful
		// check. Its fetch time is the last known good check time.
		if rateLimited || networkFailure {
			if answer := cachedReleaseAnswer(cache, err); answer != nil {
				return answer, nil
			}
		}

		// Совсем нет кэша (первый запуск, свежая установка), а адрес уже
		// упёрся в лимит: берём манифест последнего релиза. Он лежит по
		// обычному адресу ассета и квоту API не расходует. Заметок к релизу в
		// манифесте нет, зато версия, ссылка и файлы установки известны.
		if rateLimited && cfg.FallbackManifestURL != "" {
			if fallback, fallbackErr := fetchReleaseFromManifest(ctx, cfg); fallbackErr == nil {
				log.Warningf(
					"community updates: GitHub rate limit (%d), using the release manifest %s",
					statusErr.statusCode, fallback.TagName,
				)
				return &fetchResult{
					release:     fallback,
					stale:       true,
					checkedAt:   time.Now().UTC(),
					lastError:   staleReason(err),
					rateLimited: true,
				}, nil
			} else {
				log.Infof("community updates: fallback manifest failed too: %s", fallbackErr)
			}
		}

		// Nothing to fall back to. A rate limit is reported as its own error, so
		// that the API can answer with 503 and a hint when to retry instead of a
		// generic failure.
		if rateLimited {
			return nil, rateLimitError(statusErr)
		}

		return nil, fmt.Errorf("community updates: failed to fetch release: %w", err)
	}

	release := new(Release)
	if err := json.Unmarshal(body, release); err != nil {
		return nil, fmt.Errorf("community updates: failed to parse release: %w", err)
	}
	if release.TagName == "" {
		return nil, errors.New("community updates: release has no tag")
	}

	if cfg.CacheFile != "" {
		(&releaseCacheFile{
			ETag:      etag,
			FetchedAt: time.Now().UTC(),
			Body:      json.RawMessage(append([]byte(nil), body...)),
		}).save(cfg.CacheFile)
	}

	return &fetchResult{release: release, checkedAt: time.Now().UTC()}, nil
}

// cachedReleaseAnswer builds a stale answer from the cached release document, or
// returns nil when there is no usable cache.
func cachedReleaseAnswer(cache *releaseCacheFile, fetchErr error) *fetchResult {
	cached, fetchedAt, err := cachedRelease(cache)
	if err != nil {
		return nil
	}
	if fetchedAt.IsZero() {
		// A cache written by an older build has no fetch time; the answer is
		// still usable, only the age of the data is unknown.
		fetchedAt = time.Now().UTC()
	}

	reason := staleReason(fetchErr)
	log.Warningf(
		"community updates: check failed (%s), using the cached release %s fetched at %s",
		reason, cached.TagName, fetchedAt.Format(time.RFC3339),
	)

	return &fetchResult{
		release:     cached,
		stale:       true,
		checkedAt:   fetchedAt,
		lastError:   reason,
		rateLimited: isRateLimitError(fetchErr),
	}
}

// isRateLimitError reports whether the failed check failed because of the GitHub
// API quota of this address.
func isRateLimitError(err error) bool {
	var statusErr *apiStatusError
	return errors.As(err, &statusErr) && statusErr.rateLimited
}

// staleReason turns the error of a failed check into one human readable line for
// Status.LastError.
func staleReason(err error) string {
	var statusErr *apiStatusError
	if errors.As(err, &statusErr) && statusErr.rateLimited {
		return statusErr.rateLimitMessage()
	}
	return fmt.Sprintf("the community update check failed: %s", err)
}

// fetchReleaseFromManifest describes the latest release from its manifest instead of
// the API. It is used when the API is rate limited and nothing is cached: the
// manifest URL is a plain asset download, and it carries the tag, the version, the
// release page and the install URLs. Only the release notes are missing, they come
// from the API.
func fetchReleaseFromManifest(ctx context.Context, cfg Config) (*Release, error) {
	data, err := getLimited(ctx, cfg, cfg.FallbackManifestURL, maxManifestSize, true)
	if err != nil {
		return nil, fmt.Errorf("community updates: failed to fetch the fallback manifest: %w", err)
	}

	manifest, err := ParseManifest(data)
	if err != nil {
		return nil, fmt.Errorf("community updates: failed to parse the fallback manifest: %w", err)
	}
	tag := manifest.RusManifest.Tag
	if tag == "" {
		return nil, errors.New("community updates: fallback manifest has no tag")
	}

	release := &Release{
		TagName: tag,
		HTMLURL: manifest.RusManifest.ReleaseURL,
	}
	if release.HTMLURL == "" {
		release.HTMLURL = "https://github.com/CoreForgeLabs/Portmaster_RUS/releases/tag/" + tag
	}

	// Инсталлятору нужен адрес манифеста в списке ассетов: по нему он находит
	// манифест релиза. Здесь это ровно тот файл, который мы только что прочитали.
	release.Assets = append(release.Assets, ReleaseAsset{
		// Имя файла именно такое: FallbackManifestURL - это алиас "manifest.json".
		// По нему findManifestAsset и находит манифест, когда именованного
		// manifest-<версия>.json под этим тегом нет.
		Name: "manifest.json",
		URL:  cfg.FallbackManifestURL,
	})
	for _, artifact := range manifest.RusManifest.Artifacts {
		if len(artifact.URLs) == 0 {
			continue
		}
		name := artifact.InstallPath
		if name == "" {
			name = artifact.Filename
		}
		release.Assets = append(release.Assets, ReleaseAsset{
			Name: name,
			URL:  artifact.URLs[0],
			Size: artifact.Size,
		})
	}

	return release, nil
}

// getLimited downloads a small document with a size limit.
func getLimited(ctx context.Context, cfg Config, rawURL string, limit int64, validateHost bool) ([]byte, error) {
	if validateHost {
		if err := validateDownloadURL(rawURL, cfg.AllowedHosts); err != nil {
			return nil, err
		}
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, http.NoBody)
	if err != nil {
		return nil, fmt.Errorf("failed to create request: %w", err)
	}
	req.Header.Set("User-Agent", cfg.UserAgent)
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("X-GitHub-Api-Version", "2022-11-28")

	resp, err := cfg.client().Do(req)
	if err != nil {
		return nil, fmt.Errorf("request failed: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("unexpected status code %d: %s", resp.StatusCode, readErrorBody(resp.Body))
	}

	data, err := io.ReadAll(io.LimitReader(resp.Body, limit+1))
	if err != nil {
		return nil, fmt.Errorf("failed to read response: %w", err)
	}
	if int64(len(data)) > limit {
		return nil, fmt.Errorf("response exceeds the limit of %d bytes", limit)
	}

	return data, nil
}

func readErrorBody(body io.Reader) string {
	data, err := io.ReadAll(io.LimitReader(body, 512))
	if err != nil {
		return ""
	}
	return strings.TrimSpace(string(data))
}

// client returns the HTTP client of this configuration.
//
// Without an explicit client every call gets a fresh http.Client over the one
// shared transport: the redirect policy depends on the allowed hosts of the
// configuration, and the host allow list must hold for redirect targets too -
// otherwise one 302 from an allowed host is enough to leave the list.
func (cfg Config) client() *http.Client {
	if cfg.HTTPClient != nil {
		return cfg.HTTPClient
	}
	return &http.Client{
		Transport:     sharedTransport,
		CheckRedirect: redirectPolicy(cfg.AllowedHosts),
	}
}

// newSharedTransport builds the transport of the default client.
func newSharedTransport() http.RoundTripper {
	base, ok := http.DefaultTransport.(*http.Transport)
	if !ok {
		return http.DefaultTransport
	}

	transport := base.Clone()
	// Bound the part that must always be fast, without bounding the body.
	transport.ResponseHeaderTimeout = DefaultTimeout
	return transport
}

// redirectPolicy refuses a redirect that leaves the allow list of the
// configuration or that downgrades to plain HTTP.
func redirectPolicy(allowedHosts []string) func(req *http.Request, via []*http.Request) error {
	return func(req *http.Request, via []*http.Request) error {
		if len(via) >= maxRedirects {
			return fmt.Errorf("%w: stopped after %d redirects", ErrInvalidDownloadURL, maxRedirects)
		}
		return validateDownloadURL(req.URL.String(), allowedHosts)
	}
}

func isLoopbackHost(host string) bool {
	if strings.EqualFold(host, "localhost") {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}

// ensureBackupDir creates the backup directory of the given version.
//
// The permissions are intentionally left to the inheritance of the parent
// directory: the core service runs as LocalSystem, which may write to
// C:\ProgramData\Portmaster anyway. Setting an explicit read-only ACL here
// would break the backup when the core runs with fewer privileges.
func ensureBackupDir(backupRoot, version string) (string, error) {
	dir := filepath.Join(backupRoot, sanitizeDirName(version))
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", fmt.Errorf("failed to create backup directory %q: %w", dir, err)
	}
	return dir, nil
}

func sanitizeDirName(name string) string {
	cleaned := strings.TrimSpace(name)
	if cleaned == "" {
		return "unknown"
	}
	replacer := strings.NewReplacer("/", "_", "\\", "_", ":", "_", "*", "_", "?", "_", `"`, "_", "<", "_", ">", "_", "|", "_")
	cleaned = replacer.Replace(cleaned)
	cleaned = strings.Trim(cleaned, " .")
	if cleaned == "" || cleaned == "." || cleaned == ".." {
		return "unknown"
	}
	return cleaned
}
