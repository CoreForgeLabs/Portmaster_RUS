package firewall

import (
	"runtime"
	"testing"
)

// setExcludePathsForTest overrides the exclusion list for the duration of the
// test and restores it afterwards.
func setExcludePathsForTest(t *testing.T, paths []string) {
	t.Helper()

	excludePathsGetterLock.Lock()
	previous := excludePathsGetter
	excludePathsGetter = func() []string { return paths }
	excludePathsGetterLock.Unlock()

	t.Cleanup(func() {
		excludePathsGetterLock.Lock()
		excludePathsGetter = previous
		excludePathsGetterLock.Unlock()
	})
}

// TestIsExcludedProcessPath tests directory matching, including the mandatory
// trailing separator and the case-insensitive matching on Windows.
func TestIsExcludedProcessPath(t *testing.T) {
	if runtime.GOOS != "windows" {
		t.Skip("test data is Windows specific")
	}

	setExcludePathsForTest(t, []string{
		`D:\Games\Tools`,
		`D:\Games\Utilities\`, // A trailing separator must not matter.
		"",                    // Empty entries are ignored.
		"   ",                 // Blank entries are ignored.
		`C:\`,                 // Filesystem roots are ignored.
	})

	for _, tc := range []struct {
		path string
		want bool
	}{
		{`D:\Games\Tools\game.exe`, true},
		{`D:\Games\Tools\sub\dir\tool.exe`, true},
		{`d:\games\tools\game.exe`, true}, // Case-insensitive on Windows.
		{`D:/Games/Tools/game.exe`, true}, // Forward slashes are normalized.
		{`D:\Games\Tools2\game.exe`, false},
		{`D:\Games\Tools`, false},
		{`D:\Games\Utilities\util.exe`, true},
		{`D:\Games\Utilities2\util.exe`, false},
		{`D:\Other\game.exe`, false},
		{`C:\Windows\system32\cmd.exe`, false}, // Root entries are ignored.
		{"", false},
	} {
		if got := isExcludedProcessPath(tc.path); got != tc.want {
			t.Errorf("isExcludedProcessPath(%q) = %v, want %v", tc.path, got, tc.want)
		}
	}
}

// TestIsExcludedProcessPathEmptyList tests that an empty list matches nothing.
func TestIsExcludedProcessPathEmptyList(t *testing.T) {
	setExcludePathsForTest(t, nil)

	if isExcludedProcessPath(`D:\Games\Tools\game.exe`) {
		t.Error("expected no match with an empty exclusion list")
	}
	if isExcludedProcessPath("") {
		t.Error("expected no match for an empty path")
	}
}

// TestIsExcludedPathRoot tests the detection of filesystem roots.
func TestIsExcludedPathRoot(t *testing.T) {
	root := `C:\`
	notRoot := `D:\Games`
	sep := `\`
	if runtime.GOOS != "windows" {
		root = "/"
		notRoot = "/opt/games"
		sep = "/"
	}

	for _, tc := range []struct {
		path string
		want bool
	}{
		{root, true},
		{sep, true},
		{notRoot, false},
		{".", false},
		{`\\server\share`, true}, // UNC share roots are roots, too.
		{`\\server\share\folder`, false},
	} {
		if got := isExcludedPathRoot(tc.path); got != tc.want {
			t.Errorf("isExcludedPathRoot(%q) = %v, want %v", tc.path, got, tc.want)
		}
	}
}

// TestValidateExcludePaths tests the validation of the exclusion list.
func TestValidateExcludePaths(t *testing.T) {
	root := `C:\`
	if runtime.GOOS != "windows" {
		root = "/"
	}

	if err := validateExcludePaths([]string{`D:\Games\Tools`, "", "   "}); err != nil {
		t.Errorf("unexpected error for a valid list: %v", err)
	}
	if err := validateExcludePaths([]string{}); err != nil {
		t.Errorf("unexpected error for an empty list: %v", err)
	}
	if err := validateExcludePaths([]string{`D:\Games\Tools`, root}); err == nil {
		t.Errorf("expected an error for the filesystem root %q", root)
	}
	if err := validateExcludePaths([]string{`relative\path`}); err == nil {
		t.Error("expected an error for a relative path")
	}
	if err := validateExcludePaths([]string{`Games`}); err == nil {
		t.Error("expected an error for a bare directory name")
	}
	if err := validateExcludePaths("not a list"); err == nil {
		t.Error("expected an error for a wrong value type")
	}
}
