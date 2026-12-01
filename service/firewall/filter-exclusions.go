package firewall

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"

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
			"an existing folder; relative paths, empty entries and paths that are too " +
			"long are rejected. At most " + fmt.Sprint(maxExcludePathsEntries) + " folders " +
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
		return "", errExcludePathEmpty
	}
	if strings.ContainsRune(trimmed, 0) {
		return "", errors.New("path contains a NUL character")
	}

	// Remove the long path prefix, so that "\\?\C:\Games" and "C:\Games"
	// are treated as the same folder.
	trimmed = stripLongPathPrefix(trimmed)

	if !filepath.IsAbs(trimmed) {
		return "", errExcludePathNotAbs
	}

	cleaned := filepath.Clean(trimmed)
	if cleaned == "" || cleaned == "." {
		return "", errExcludePathEmpty
	}

	// Clean keeps a trailing separator only for filesystem roots. Strip it
	// everywhere else, so that "C:\Games\" and "C:\Games" are identical.
	if !isExcludedPathRoot(cleaned) {
		cleaned = strings.TrimRight(cleaned, "/\\")
		if cleaned == "" {
			return "", errExcludePathEmpty
		}
	}

	if len(cleaned) > maxExcludePathLength {
		return "", errExcludePathTooLong
	}

	return cleaned, nil
}

// stripLongPathPrefix removes the Windows long path prefix ("\\?\" and
// "\\?\UNC\") from the given path. On other platforms the path is returned
// unchanged.
func stripLongPathPrefix(path string) string {
	if runtime.GOOS != "windows" {
		return path
	}

	const (
		longPathPrefix = `\\?\`
		longUNCPrefix  = `\\?\UNC\`
	)
	switch {
	case strings.HasPrefix(path, longUNCPrefix):
		return `\\` + path[len(longUNCPrefix):]
	case strings.HasPrefix(path, longPathPrefix):
		return path[len(longPathPrefix):]
	default:
		return path
	}
}

// validateExcludePaths checks the configured list of excluded folders. Every
// non-empty entry must be an absolute path that points to an existing folder,
// the number of entries and the length of a single entry are limited.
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
			return fmt.Errorf("too many folders: at most %d folders may be excluded", maxExcludePathsEntries)
		}

		normalized, err := normalizeExcludedPath(entry)
		if err != nil {
			return fmt.Errorf("entry #%d (%q): %w", pos+1, entry, err)
		}

		// Filesystem roots may be excluded, but only if this is enabled.
		if !allowRootExclusions && isExcludedPathRoot(normalized) {
			return fmt.Errorf("entry #%d (%q): filesystem roots cannot be excluded, please use a directory instead", pos+1, entry)
		}

		info, statErr := os.Stat(normalized)
		switch {
		case os.IsNotExist(statErr):
			return fmt.Errorf("entry #%d (%q): folder does not exist", pos+1, normalized)
		case statErr != nil:
			return fmt.Errorf("entry #%d (%q): cannot access folder: %v", pos+1, normalized, statErr)
		case !info.IsDir():
			return fmt.Errorf("entry #%d (%q): path is a file, not a folder", pos+1, normalized)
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

// persistExcludedPaths stores the given list, which must already be valid. It is
// used by the startup repair to write the surviving entries back to the
// configuration.
func persistExcludedPaths(paths []string) error {
	// Pass the list as a list of interface values, just like the JSON API does.
	// The config package compares the migrated value with the original one (see
	// migrateValue) and that comparison panics if both values have the same
	// uncomparable type, which is the case for two string slices. Changing the
	// type makes the comparison safe.
	rawPaths := make([]interface{}, len(paths))
	for pos, path := range paths {
		rawPaths[pos] = path
	}

	return config.SetConfigOption(CfgOptionExcludePathsKey, rawPaths)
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

// survivingExcludePaths splits the given list into the entries that still point
// to an existing folder and the entries that have to be dropped.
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

		info, statErr := os.Stat(normalized)
		if statErr != nil || !info.IsDir() {
			dropped = append(dropped, normalized)
			continue
		}

		kept = append(kept, normalized)
	}

	// Deduplicate the survivors, so that the stored list is already clean.
	kept = normalizeExcludePaths(kept)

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

	for _, excludedPath := range excludedPaths {
		prefix, ok := excludePathPrefix(excludedPath)
		if !ok {
			continue
		}

		if strings.HasPrefix(processPath, prefix) {
			return true
		}
	}

	return false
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
