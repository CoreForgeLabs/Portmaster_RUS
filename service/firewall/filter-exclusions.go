package firewall

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"unicode/utf8"

	"github.com/safing/portmaster/base/config"
	"github.com/safing/portmaster/base/log"
	"github.com/safing/portmaster/base/notifications"
	"github.com/safing/portmaster/service/network"
)

const (
	// CfgOptionExcludePathsKey is the configuration key of the list of paths whose
	// processes are excluded from filtering.
	CfgOptionExcludePathsKey = "filter/excludePaths"

	// cfgOptionExcludePathsOrder defines the display order of the option.
	cfgOptionExcludePathsOrder = 82

	// maxExcludePathsEntries limits the number of folders that may be excluded.
	// The list is checked for every new connection, so it must stay small.
	maxExcludePathsEntries = 64

	// maxExcludePathLength limits the length of a single excluded path.
	maxExcludePathLength = 1024

	// allowRootExclusions defines whether filesystem roots (for example "C:\"
	// or "/") may be excluded. It is disabled on purpose: excluding a whole
	// drive would disable the privacy filter for every process on that drive.
	// The matching code still handles roots correctly (see excludePathPrefix),
	// but the validation rejects them, so they can never be stored.
	allowRootExclusions = false
)

// pathMatchingIsCaseInsensitive defines whether paths must be compared
// case-insensitively. This is the case on Windows.
const pathMatchingIsCaseInsensitive = runtime.GOOS == "windows"

// Errors returned by normalizeExcludedPath. They are wrapped with the position
// of the offending entry before they are reported to the user.
//
// Every rejection is additionally carried by a stable, machine readable code
// (see base/config/errcode.go), so that the user interface can show a
// translated message instead of the English text of the core.
var (
	errExcludePathEmpty   = errors.New("path is empty")
	errExcludePathNotAbs  = errors.New("path is not absolute")
	errExcludePathTooLong = fmt.Errorf("path is too long (at most %d characters are allowed)", maxExcludePathLength)
)

// excludePathsNotificationID is the ID of the notification that the
// notifications module creates for an invalid excluded folders setting while
// loading the configuration. See showConfigLoadingErrors in
// base/notifications/module.go.
var excludePathsNotificationID = "config:validation-error:" + CfgOptionExcludePathsKey

// configValidationStateID is the module state of the notifications module that
// reports invalid settings found while loading the configuration.
const configValidationStateID = "config:validation-errors-on-load"

var (
	// excludePathsGetter is the high performance getter for the exclusion list.
	// It is created lazily and always returns the currently active value.
	excludePathsGetterLock sync.Mutex
	excludePathsGetter     config.StringArrayOption
)

var (
	// excludePathPrefixCacheLock protects the prefix cache below.
	excludePathPrefixCacheLock sync.Mutex

	// excludePathPrefixCacheSource is a copy of the list the cached prefixes
	// were built from.
	excludePathPrefixCacheSource []string

	// excludePathPrefixCachePrefixes holds the matching prefixes of
	// excludePathPrefixCacheSource.
	excludePathPrefixCachePrefixes []string

	// excludePathPrefixCacheBuilds counts how often the cache was rebuilt. It is
	// only read by tests to verify that the prefixes are rebuilt when the list
	// changes, but not on every lookup.
	excludePathPrefixCacheBuilds int
)

var (
	// capturedPathsLock protects capturedExcludePaths.
	capturedPathsLock sync.Mutex

	// capturedExcludePaths holds the list of the last migrated option value. It
	// is needed to repair a list that was rejected as a whole while loading the
	// configuration, because the config package does not expose the rejected
	// value itself.
	capturedExcludePaths []string
)

// registerExcludePathsOption registers the configuration option that holds the
// list of paths whose processes are excluded from filtering.
func registerExcludePathsOption() error {
	err := config.Register(&config.Option{
		Name: "Excluded Folders",
		Key:  CfgOptionExcludePathsKey,
		Description: "Programs started from these folders or their subfolders bypass " +
			"the privacy filter completely: no prompts, no blocks and no DNS filtering.",
		Help: "Connections of matching processes are neither filtered nor tunneled: " +
			"they are accepted right away and are only shown in the user interface " +
			"for transparency. DNS packets that such a process sends itself are not " +
			"redirected to the Portmaster resolver and DNS responses are not filtered. " +
			"Note that most applications resolve names through the DNS client service " +
			"of the operating system; those queries are sent by a system process and " +
			"are therefore handled by the regular rules.\n\n" +
			"Paths are matched against the binary path of the process. A folder always " +
			"includes all of its subfolders. Paths must be absolute and must point to " +
			"an existing folder when the list is saved; relative paths, empty entries " +
			"and paths that are too long are rejected. At most " + fmt.Sprint(maxExcludePathsEntries) + " folders " +
			"may be excluded. Trailing separators are removed, duplicates are dropped " +
			"and empty entries are ignored. On Windows, matching is case-insensitive. " +
			"Filesystem roots (for example C:\\ or /) cannot be excluded, because " +
			"that would turn the filter off for the whole drive.",
		OptType:        config.OptTypeStringArray,
		ExpertiseLevel: config.ExpertiseLevelExpert,
		ReleaseLevel:   config.ReleaseLevelStable,
		DefaultValue:   []string{},
		ValidationFunc: validateExcludePaths,
		Migrations:     []config.MigrationFunc{migrateExcludePaths},
		Annotations: config.Annotations{
			config.DisplayHintAnnotation:  config.DisplayHintOrdered,
			config.DisplayOrderAnnotation: cfgOptionExcludePathsOrder,
			config.CategoryAnnotation:     "Advanced",
		},
	})
	if err != nil {
		return err
	}

	excludePathsGetterLock.Lock()
	excludePathsGetter = config.Concurrent.GetAsStringArray(CfgOptionExcludePathsKey, nil)
	excludePathsGetterLock.Unlock()

	return nil
}

// migrateExcludePaths normalizes and deduplicates the configured list before it
// is validated and stored. It works for values that come from the config file
// (which are decoded as []interface{}) as well as for values set through the
// API (which are []string).
func migrateExcludePaths(_ *config.Option, value any) any {
	switch paths := value.(type) {
	case []string:
		// Remember the value for a possible repair on startup, before it is
		// normalized and validated.
		captureExcludePaths(paths)
		return normalizeExcludePaths(paths)
	case []any:
		converted := make([]string, 0, len(paths))
		for _, entry := range paths {
			entryString, ok := entry.(string)
			if !ok {
				// Leave unfamiliar values alone, validateExcludePaths reports them.
				captureExcludePaths(nil)
				return value
			}
			converted = append(converted, entryString)
		}
		captureExcludePaths(converted)
		return normalizeExcludePaths(converted)
	default:
		captureExcludePaths(nil)
		return value
	}
}

// normalizeExcludePaths normalizes all entries of the given list: surrounding
// whitespace is trimmed, trailing separators are removed, empty entries are
// dropped and duplicates are removed (case-insensitively on Windows). Entries
// that cannot be normalized are kept as they are, so that validateExcludePaths
// can report them with a proper error message.
func normalizeExcludePaths(paths []string) []string {
	normalized := make([]string, 0, len(paths))
	seen := make(map[string]struct{}, len(paths))

	for _, entry := range paths {
		value, err := normalizeExcludedPath(entry)
		if err != nil {
			// Keep the raw (trimmed) entry so that validation can report the
			// problem instead of silently dropping the users input.
			value = strings.TrimSpace(entry)
			if value == "" {
				continue
			}
		}

		key := value
		if pathMatchingIsCaseInsensitive {
			key = strings.ToLower(key)
		}
		if _, duplicate := seen[key]; duplicate {
			continue
		}
		seen[key] = struct{}{}

		normalized = append(normalized, value)
	}

	return normalized
}

// normalizeExcludedPath normalizes a single excluded folder path:
//
//   - surrounding whitespace is trimmed and empty paths are rejected;
//   - the path must be absolute;
//   - the path is cleaned, which also converts separators to the platform
//     separator and resolves "." and ".." elements;
//   - a trailing separator is removed, except for filesystem roots;
//   - the length is limited to maxExcludePathLength.
//
// The case of the path is preserved; matching compares case-insensitively on
// Windows. The path is not checked for existence, see validateExcludePaths.
func normalizeExcludedPath(path string) (string, error) {
	trimmed := strings.TrimSpace(path)
	if trimmed == "" {
		return "", config.WrapCodedValidationError(config.CodeEmpty, nil, errExcludePathEmpty)
	}
	if strings.ContainsRune(trimmed, 0) {
		// The path itself is not passed as a parameter: it contains a NUL
		// character, which must never end up in a message that is sent over the
		// API. The entry number is added by the caller.
		return "", config.NewCodedValidationError(config.CodeInvalidChars, nil, "path contains a NUL character")
	}

	// Long path prefixed paths are absolute, too; the check has to happen before
	// the prefix is removed, so that a device path is not mistaken for a
	// relative path.
	if !filepath.IsAbs(trimmed) {
		return "", config.WrapCodedValidationError(config.CodeNotAbsolute,
			map[string]string{config.ParamPath: trimmed}, errExcludePathNotAbs)
	}

	// Clean before removing the long path prefix: filepath.Clean treats a device
	// path differently than a regular one, therefore the prefix must still be in
	// place when ".." elements are resolved.
	havingLongPathPrefix := hasLongPathPrefix(trimmed)
	cleaned := filepath.Clean(trimmed)
	cleaned = stripLongPathPrefix(cleaned)
	if cleaned == "" || cleaned == "." {
		return "", config.WrapCodedValidationError(config.CodeEmpty, nil, errExcludePathEmpty)
	}

	// Without the long path prefix the Win32 API silently drops trailing dots
	// and spaces of every path element, so "C:\Games." and "C:\Games" are the
	// same folder. With the prefix such names are literal and must be kept.
	if !havingLongPathPrefix {
		cleaned = trimWindowsTrailingDotsAndSpaces(cleaned)
		if cleaned == "" || cleaned == "." {
			return "", config.WrapCodedValidationError(config.CodeEmpty, nil, errExcludePathEmpty)
		}
	}

	// Clean keeps a trailing separator only for filesystem roots. Strip it
	// everywhere else, so that "C:\Games\" and "C:\Games" are identical.
	if !isExcludedPathRoot(cleaned) {
		cleaned = strings.TrimRight(cleaned, "/\\")
		if cleaned == "" {
			return "", config.WrapCodedValidationError(config.CodeEmpty, nil, errExcludePathEmpty)
		}
	}

	// The limit is expressed in characters, which is what the user sees and what
	// the error message promises; a byte limit would reject long Cyrillic or CJK
	// paths that Windows handles without a problem.
	if utf8.RuneCountInString(cleaned) > maxExcludePathLength {
		return "", config.WrapCodedValidationError(config.CodeTooLong,
			map[string]string{
				config.ParamPath:  cleaned,
				config.ParamLimit: fmt.Sprint(maxExcludePathLength),
			}, errExcludePathTooLong)
	}

	return cleaned, nil
}

const (
	// longPathPrefix is the Windows long path prefix.
	longPathPrefix = `\\?\`
	// longUNCPrefix is the Windows long path prefix for UNC paths.
	longUNCPrefix = `\\?\UNC\`
)

// hasLongPathPrefix reports whether the given path carries a Windows long path
// prefix. The prefix is not case sensitive: Windows accepts "\\?\unc\" as
// well as "\\?\UNC\".
func hasLongPathPrefix(path string) bool {
	if runtime.GOOS != "windows" {
		return false
	}

	return hasPrefixFold(path, longUNCPrefix) || hasPrefixFold(path, longPathPrefix)
}

// stripLongPathPrefix removes the Windows long path prefix ("\\?\" and
// "\\?\UNC\") from the given path. On other platforms the path is returned
// unchanged.
func stripLongPathPrefix(path string) string {
	if runtime.GOOS != "windows" {
		return path
	}

	switch {
	case hasPrefixFold(path, longUNCPrefix):
		return `\\` + path[len(longUNCPrefix):]
	case hasPrefixFold(path, longPathPrefix):
		return path[len(longPathPrefix):]
	default:
		return path
	}
}

// hasPrefixFold reports whether s begins with prefix, ignoring case.
func hasPrefixFold(s, prefix string) bool {
	return len(s) >= len(prefix) && strings.EqualFold(s[:len(prefix)], prefix)
}

// trimWindowsTrailingDotsAndSpaces removes trailing dots and spaces from every
// element of the given path, which is how the Win32 API canonicalizes paths
// without a long path prefix. On other platforms the path is returned unchanged.
func trimWindowsTrailingDotsAndSpaces(path string) string {
	if runtime.GOOS != "windows" {
		return path
	}

	volume := filepath.VolumeName(path)
	rest := path[len(volume):]
	separator := string(filepath.Separator)

	elements := strings.Split(rest, separator)
	for pos, element := range elements {
		elements[pos] = strings.TrimRight(element, ". ")
	}

	trimmed := volume + strings.Join(elements, separator)
	if trimmed == "" {
		return path
	}

	// Trimming may leave empty elements behind (for example for "C:\Games\..."),
	// so clean the result once more.
	return filepath.Clean(trimmed)
}

// excludePathEntryError adds the number of the rejected entry to the parameters
// of a coded error, so that the user interface can point at the offending row of
// the list without parsing the message.
func excludePathEntryError(pos int, err error) error {
	code, params, ok := config.ExtractValidationCode(err)
	if !ok {
		// Not a coded error: there is nothing to add.
		return err
	}

	merged := make(map[string]string, len(params)+1)
	for name, value := range params {
		merged[name] = value
	}
	merged[config.ParamEntry] = fmt.Sprint(pos + 1)

	return config.WrapCodedValidationError(code, merged, err)
}

// excludePathErrorParams returns the parameters of a machine readable
// validation error for the entry at the given position. The position is one
// based, exactly like in the message of the error.
func excludePathErrorParams(pos int, path string) map[string]string {
	return map[string]string{
		config.ParamEntry: fmt.Sprint(pos + 1),
		config.ParamPath:  path,
	}
}

// validateExcludePaths checks the configured list of excluded folders. Every
// non-empty entry must be an absolute path that points to an existing folder,
// the number of entries and the length of a single entry are limited.
//
// Checking that a folder exists touches the disk and, for a path on an
// unavailable network share, may block for many seconds. This function is
// called while the configuration is loaded at service startup, so the existence
// check is skipped there: the service must report that it is running before the
// service manager times the start out. Every value that comes from the user
// (API, user interface) is checked in full.
func validateExcludePaths(value interface{}) error {
	paths, ok := value.([]string)
	if !ok {
		return errors.New("expected a list of paths")
	}

	// Count the entries that actually count towards the limit, so that a list
	// full of empty strings is not rejected.
	entries := 0
	for pos, entry := range paths {
		// Empty entries are ignored when matching and are therefore harmless.
		if strings.TrimSpace(entry) == "" {
			continue
		}
		entries++
		if entries > maxExcludePathsEntries {
			return config.NewCodedValidationError(config.CodeTooMany,
				map[string]string{config.ParamLimit: fmt.Sprint(maxExcludePathsEntries)},
				"too many folders: at most %d folders may be excluded", maxExcludePathsEntries)
		}

		normalized, err := normalizeExcludedPath(entry)
		if err != nil {
			return fmt.Errorf("entry #%d (%q): %w", pos+1, entry, excludePathEntryError(pos, err))
		}

		// Filesystem roots may be excluded, but only if this is enabled.
		if !allowRootExclusions && isExcludedPathRoot(normalized) {
			return fmt.Errorf("entry #%d (%q): %w", pos+1, entry,
				config.NewCodedValidationError(config.CodeIsRoot, excludePathErrorParams(pos, entry),
					"filesystem roots cannot be excluded, please use a directory instead"))
		}

		// Never touch the filesystem while the configuration is loaded: an
		// unavailable network path would block the service start.
		if config.IsConfigLoading() {
			continue
		}

		info, statErr := os.Stat(normalized)
		switch {
		case os.IsNotExist(statErr):
			return fmt.Errorf("entry #%d (%q): %w", pos+1, normalized,
				config.NewCodedValidationError(config.CodeNotExists, excludePathErrorParams(pos, normalized),
					"folder does not exist"))
		case statErr != nil:
			return fmt.Errorf("entry #%d (%q): %w", pos+1, normalized,
				config.NewCodedValidationError(config.CodeCannotAccess, excludePathErrorParams(pos, normalized),
					"cannot access folder: %v", statErr))
		case !info.IsDir():
			return fmt.Errorf("entry #%d (%q): %w", pos+1, normalized,
				config.NewCodedValidationError(config.CodeNotDir, excludePathErrorParams(pos, normalized),
					"path is a file, not a folder"))
		}
	}

	return nil
}

// repairExcludePathsOnStartup drops excluded folders that are no longer
// available, because otherwise a single vanished folder invalidates the whole
// list: the value falls back to the default (no exclusions at all) and the
// stored list is lost on the next configuration save.
//
// It must be called after the config module has started, so that the loaded
// configuration and its validation errors are known. Failures are only logged,
// so that the firewall module still starts.
//
// The rejected list is taken from the last migration run (see
// capturedExcludePaths), because the config package exposes neither the rejected
// values nor the path of the config file.
func repairExcludePathsOnStartup() {
	loadErrors := config.GetLoadedConfigValidationErrors()
	_, _, err := repairExcludePaths(
		loadErrors,
		capturedExcludePathsForRepair(),
		persistExcludedPaths,
		func(kept, dropped []string) {
			log.Warningf(
				"filter: dropped %d excluded folder(s) that are no longer available (%s), %d folder(s) are kept",
				len(dropped), strings.Join(dropped, ", "), len(kept),
			)

			// The notifications module reported the setting as invalid while
			// loading the configuration (it starts before this module), so that
			// notification is stale now and can be removed.
			notifications.Delete(excludePathsNotificationID)

			// The same goes for the module state that tells the user to update
			// the invalid settings: the list has just been repaired. Other
			// settings may still be invalid, so the state is only removed when
			// our option was the only one that failed to load.
			if hasOnlyExcludePathsLoadErrors(loadErrors) {
				notifications.RemoveState(configValidationStateID)
			}
		},
	)
	if err != nil {
		log.Errorf("filter: failed to repair excluded folders: %s", err)
	}
}

// persistExcludedPaths stores the given list, which must already be normalized
// and structurally valid. It is used by the startup repair to write the
// surviving entries back to the configuration.
//
// It must not use config.SetConfigOption: that would run the full validation
// again - including the filesystem check that may block on an unavailable
// network path - and it would rewrite the whole configuration file from the
// active values, which silently drops every value that failed to load and every
// key this version does not know. ApplyRepairedConfigValue patches only the node
// of this option and leaves the rest of the file alone.
func persistExcludedPaths(paths []string) error {
	repaired := make([]string, len(paths))
	copy(repaired, paths)

	if err := config.ApplyRepairedConfigValue(CfgOptionExcludePathsKey, repaired); err != nil {
		return err
	}

	// Remember the repaired list as the last known value of the option, so that
	// a repeated repair does not write the same value again.
	captureExcludePaths(repaired)

	return nil
}

// repairExcludePaths decides which excluded folders to keep and persists the
// survivors with the given function. It returns the kept and dropped entries.
//
// Nothing is written, nothing is dropped and the callback is not called if the
// option did not fail to load, if the known value is still fine, or if the
// rejected value is unknown.
func repairExcludePaths(
	loadErrors []*config.ValidationError,
	rawPaths []string,
	persist func(paths []string) error,
	onRepaired func(kept, dropped []string),
) (kept, dropped []string, err error) {
	// The option loaded fine, there is nothing to repair.
	if !hasExcludePathsLoadError(loadErrors) {
		return nil, nil, nil
	}

	// Without the rejected value we cannot tell which entries are still valid,
	// so the configuration must not be touched.
	if rawPaths == nil {
		return nil, nil, errors.New("the rejected value is not known")
	}

	kept, dropped = survivingExcludePaths(rawPaths)
	if len(dropped) == 0 {
		// Nothing to repair: either the value is fine or it was already
		// repaired. Do not write and do not log.
		return nil, nil, nil
	}

	// Never store a nil list: the option must stay present in the config file
	// instead of silently disappearing from it.
	if kept == nil {
		kept = []string{}
	}

	if err = persist(kept); err != nil {
		return nil, dropped, err
	}

	if onRepaired != nil {
		onRepaired(kept, dropped)
	}

	return kept, dropped, nil
}

// hasOnlyExcludePathsLoadErrors reports whether the given load errors concern the
// exclusion list only. It is used to decide whether the module state about
// invalid settings can be removed after the list has been repaired.
func hasOnlyExcludePathsLoadErrors(loadErrors []*config.ValidationError) bool {
	seen := false
	for _, validationError := range loadErrors {
		if validationError == nil || validationError.Option == nil {
			continue
		}
		if validationError.Option.Key != CfgOptionExcludePathsKey {
			return false
		}
		seen = true
	}

	return seen
}

// hasExcludePathsLoadError checks whether loading the configuration reported a
// validation error for the exclusion list.
func hasExcludePathsLoadError(loadErrors []*config.ValidationError) bool {
	for _, validationError := range loadErrors {
		if validationError == nil || validationError.Option == nil {
			continue
		}
		if validationError.Option.Key == CfgOptionExcludePathsKey {
			return true
		}
	}

	return false
}

// survivingExcludePaths splits the given list into the entries that can be
// stored again and the entries that have to be dropped.
//
// It only checks the structure of the entries - normalization, filesystem roots
// and the entry limit - and deliberately never touches the filesystem: it runs
// on the startup path, where a single unavailable network share must not delay
// the service start. Folders that vanished from disk are harmless, they simply
// never match a process path, and a stale entry is not worth a start timeout.
func survivingExcludePaths(rawPaths []string) (kept, dropped []string) {
	kept = make([]string, 0, len(rawPaths))

	for _, entry := range rawPaths {
		// Empty entries are ignored by the validation and never cause an error.
		if strings.TrimSpace(entry) == "" {
			continue
		}

		normalized, normalizeErr := normalizeExcludedPath(entry)
		switch {
		case normalizeErr != nil:
			dropped = append(dropped, strings.TrimSpace(entry))
			continue
		case !allowRootExclusions && isExcludedPathRoot(normalized):
			dropped = append(dropped, normalized)
			continue
		}

		kept = append(kept, normalized)
	}

	// Deduplicate the survivors, so that the stored list is already clean.
	kept = normalizeExcludePaths(kept)

	// Enforce the entry limit. A list that is longer than the limit is rejected
	// as a whole while loading the configuration, so the repair has to cut it
	// down: otherwise the repaired value would be rejected again and could never
	// be stored.
	if len(kept) > maxExcludePathsEntries {
		dropped = append(dropped, kept[maxExcludePathsEntries:]...)
		kept = kept[:maxExcludePathsEntries]
	}

	return kept, dropped
}

// captureExcludePaths stores a copy of the given list for a later repair.
func captureExcludePaths(paths []string) {
	var copied []string
	if paths != nil {
		copied = make([]string, len(paths))
		copy(copied, paths)
	}

	capturedPathsLock.Lock()
	capturedExcludePaths = copied
	capturedPathsLock.Unlock()
}

// capturedExcludePathsForRepair returns a copy of the list that was rejected
// while loading the configuration.
func capturedExcludePathsForRepair() []string {
	capturedPathsLock.Lock()
	defer capturedPathsLock.Unlock()

	if capturedExcludePaths == nil {
		return nil
	}

	copied := make([]string, len(capturedExcludePaths))
	copy(copied, capturedExcludePaths)

	return copied
}

// isExcludedPathRoot checks whether the given path is a filesystem root, like
// "C:\", "/" or "\\server\share".
func isExcludedPathRoot(path string) bool {
	cleaned := filepath.Clean(path)

	// Remove the volume name, if there is one, e.g. "C:" or "\\server\share".
	cleaned = strings.TrimPrefix(cleaned, filepath.VolumeName(cleaned))

	// A root only consists of separators.
	return strings.Trim(cleaned, "/"+string(filepath.Separator)) == ""
}

// getExcludePaths returns the currently configured list of excluded paths. The
// value is always read from the active configuration, so changes apply without
// a restart.
func getExcludePaths() []string {
	excludePathsGetterLock.Lock()
	if excludePathsGetter == nil {
		excludePathsGetter = config.Concurrent.GetAsStringArray(CfgOptionExcludePathsKey, nil)
	}
	getter := excludePathsGetter
	excludePathsGetterLock.Unlock()

	return getter()
}

// isExcludedProcessPath checks whether the given process binary path lies
// within one of the excluded paths.
func isExcludedProcessPath(path string) bool {
	if path == "" {
		return false
	}

	excludedPaths := getExcludePaths()
	if len(excludedPaths) == 0 {
		return false
	}

	// Normalize the path of the process.
	processPath := normalizeForComparison(path)
	if processPath == "" {
		return false
	}

	for _, prefix := range excludePathPrefixes(excludedPaths) {
		if strings.HasPrefix(processPath, prefix) {
			return true
		}
	}

	return false
}

// excludePathPrefixes returns the matching prefixes of the given exclusion list.
//
// Normalizing up to 64 paths for every new connection is avoidable work, so the
// result is cached until the configuration list changes. The comparison of the
// cached list with the current one does not allocate.
func excludePathPrefixes(excludedPaths []string) []string {
	excludePathPrefixCacheLock.Lock()
	if sameStringSlices(excludePathPrefixCacheSource, excludedPaths) {
		prefixes := excludePathPrefixCachePrefixes
		excludePathPrefixCacheLock.Unlock()
		return prefixes
	}
	excludePathPrefixCacheLock.Unlock()

	prefixes := make([]string, 0, len(excludedPaths))
	for _, excludedPath := range excludedPaths {
		if prefix, ok := excludePathPrefix(excludedPath); ok {
			prefixes = append(prefixes, prefix)
		}
	}

	source := make([]string, len(excludedPaths))
	copy(source, excludedPaths)

	excludePathPrefixCacheLock.Lock()
	excludePathPrefixCacheSource = source
	excludePathPrefixCachePrefixes = prefixes
	excludePathPrefixCacheBuilds++
	excludePathPrefixCacheLock.Unlock()

	return prefixes
}

// sameStringSlices reports whether both slices contain the same strings in the
// same order. It does not allocate memory.
func sameStringSlices(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for pos := range a {
		if a[pos] != b[pos] {
			return false
		}
	}

	return true
}

// excludePathPrefix normalizes an excluded folder and turns it into a matching
// prefix that always ends with a path separator. This way a nested folder
// matches, while "D:\Games\Tools" does not match "D:\Games\Tools2".
// Filesystem roots already end with a separator and are returned as they are,
// so that excluding "C:\" matches everything on that drive.
func excludePathPrefix(excludedPath string) (string, bool) {
	normalized, err := normalizeExcludedPath(excludedPath)
	if err != nil {
		// Entries that cannot be normalized can never match, they are already
		// rejected by validateExcludePaths.
		return "", false
	}

	prefix := normalizeForComparison(normalized)
	if prefix == "" {
		return "", false
	}
	if !strings.HasSuffix(prefix, string(filepath.Separator)) {
		prefix += string(filepath.Separator)
	}

	return prefix, true
}

// normalizeForComparison prepares a path for a plain string comparison with
// the exclusion list.
func normalizeForComparison(path string) string {
	if path == "" {
		return ""
	}

	path = stripLongPathPrefix(path)
	cleaned := filepath.Clean(path)
	if cleaned == "." && path != "." {
		return ""
	}
	if pathMatchingIsCaseInsensitive {
		cleaned = strings.ToLower(cleaned)
	}

	return cleaned
}

// isExcludedConnection checks whether the process of the given connection is
// excluded from filtering.
func isExcludedConnection(conn *network.Connection) bool {
	if conn == nil {
		return false
	}

	proc := conn.Process()
	if proc == nil {
		return false
	}

	// Check the main binary path first.
	if isExcludedProcessPath(proc.Path) {
		return true
	}

	// Fall back to the alternative binary path, which is set for example for
	// scripts, interpreters and app images.
	if proc.MatchingPath != "" && proc.MatchingPath != proc.Path {
		return isExcludedProcessPath(proc.MatchingPath)
	}

	return false
}
