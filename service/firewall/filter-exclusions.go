package firewall

import (
	"errors"
	"path/filepath"
	"runtime"
	"strings"
	"sync"

	"github.com/safing/portmaster/base/config"
	"github.com/safing/portmaster/service/network"
)

// CfgOptionExcludePathsKey is the configuration key of the list of paths whose
// processes are excluded from filtering.
const CfgOptionExcludePathsKey = "filter/excludePaths"

// cfgOptionExcludePathsOrder defines the display order of the option.
const cfgOptionExcludePathsOrder = 82

// pathMatchingIsCaseInsensitive defines whether paths must be compared
// case-insensitively. This is the case on Windows.
const pathMatchingIsCaseInsensitive = runtime.GOOS == "windows"

var (
	// excludePathsGetter is the high performance getter for the exclusion list.
	// It is created lazily and always returns the currently active value.
	excludePathsGetterLock sync.Mutex
	excludePathsGetter     config.StringArrayOption
)

// registerExcludePathsOption registers the configuration option that holds the
// list of paths whose processes are excluded from filtering.
func registerExcludePathsOption() error {
	err := config.Register(&config.Option{
		Name: "Excluded Folders",
		Key:  CfgOptionExcludePathsKey,
		Description: "Programs started from these folders or their subfolders bypass " +
			"the privacy filter completely: no prompts, no blocks and no DNS filtering.",
		Help: "Connections of matching processes are neither filtered nor tunneled, " +
			"and their DNS queries are neither intercepted nor filtered. They are " +
			"accepted right away and are only shown in the user interface for " +
			"transparency.\n\n" +
			"Paths are matched against the binary path of the process. A directory " +
			"always includes all of its subdirectories. On Windows, matching is " +
			"case-insensitive. Empty entries are ignored. Filesystem roots (e.g. " +
			"\"C:\\\" or \"/\") must not be used, as they would exclude every process " +
			"on the system.",
		OptType:        config.OptTypeStringArray,
		ExpertiseLevel: config.ExpertiseLevelExpert,
		ReleaseLevel:   config.ReleaseLevelStable,
		DefaultValue:   []string{},
		ValidationFunc: validateExcludePaths,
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

// validateExcludePaths checks that the exclusion list does not contain paths
// that would exclude every process on the system.
func validateExcludePaths(value interface{}) error {
	paths, ok := value.([]string)
	if !ok {
		return errors.New("expected a list of paths")
	}

	for _, entry := range paths {
		// Empty entries are ignored when matching and are therefore harmless.
		if strings.TrimSpace(entry) == "" {
			continue
		}

		// Never allow excluding a whole filesystem.
		if isExcludedPathRoot(entry) {
			return errors.New("filesystem roots cannot be excluded, please use a directory instead")
		}
	}

	return nil
}

// isExcludedPathRoot checks whether the given path is a filesystem root, like
// "C:\" or "/", which must never be excluded.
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
	processPath := filepath.Clean(path)
	if pathMatchingIsCaseInsensitive {
		processPath = strings.ToLower(processPath)
	}

	for _, excludedPath := range excludedPaths {
		// Ignore entries that cannot be used for matching.
		if strings.TrimSpace(excludedPath) == "" || isExcludedPathRoot(excludedPath) {
			continue
		}

		// Normalize the excluded path and make sure it ends with a path
		// separator, so that "D:\Games\Tools" does not match
		// "D:\Games\Tools2".
		prefix := filepath.Clean(excludedPath)
		if pathMatchingIsCaseInsensitive {
			prefix = strings.ToLower(prefix)
		}
		if !strings.HasSuffix(prefix, string(filepath.Separator)) {
			prefix += string(filepath.Separator)
		}

		if strings.HasPrefix(processPath, prefix) {
			return true
		}
	}

	return false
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
