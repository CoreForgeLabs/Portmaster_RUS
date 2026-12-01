package firewall

import (
	"bytes"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"runtime"
	"strings"
	"testing"

	"github.com/safing/portmaster/base/config"
	"github.com/safing/portmaster/base/notifications"
)

// isWindows mirrors pathMatchingIsCaseInsensitive and keeps the platform
// specific test tables readable.
const isWindows = runtime.GOOS == "windows"

// testSeparator is the platform path separator.
var testSeparator = string(filepath.Separator)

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

// mustMkdirAll creates the given directory tree or fails the test.
func mustMkdirAll(t *testing.T, path string) {
	t.Helper()

	if err := os.MkdirAll(path, 0o755); err != nil {
		t.Fatalf("failed to create test directory %q: %v", path, err)
	}
}

// mustWriteFile creates a file (and its parent directories) or fails the test.
func mustWriteFile(t *testing.T, path string) {
	t.Helper()

	mustMkdirAll(t, filepath.Dir(path))
	if err := os.WriteFile(path, []byte("test"), 0o600); err != nil {
		t.Fatalf("failed to create test file %q: %v", path, err)
	}
}

// TestNormalizeExcludedPath tests the normalization of a single excluded folder
// path, including the rejection of values that can never be useful.
func TestNormalizeExcludedPath(t *testing.T) {
	type testCase struct {
		name    string
		in      string
		want    string
		wantErr bool
	}

	longPath := "/" + strings.Repeat("a", maxExcludePathLength)
	if isWindows {
		longPath = "C:\\" + strings.Repeat("a", maxExcludePathLength)
	}

	var cases []testCase
	if isWindows {
		cases = []testCase{
			{name: "plain folder", in: "C:\\Games", want: "C:\\Games"},
			{name: "trailing separator", in: "C:\\Games\\", want: "C:\\Games"},
			{name: "forward slashes", in: "C:/Games/", want: "C:\\Games"},
			{name: "surrounding spaces", in: "  C:\\Games  ", want: "C:\\Games"},
			{name: "dot element", in: "C:\\Games\\Sub\\.", want: "C:\\Games\\Sub"},
			{name: "dot dot element", in: "C:\\Games\\Sub\\..\\Other", want: "C:\\Games\\Other"},
			{name: "drive root", in: "C:\\", want: "C:\\"},
			{name: "unc root", in: "\\\\server\\share\\", want: "\\\\server\\share\\"},
			{name: "unc folder", in: "\\\\server\\share\\games", want: "\\\\server\\share\\games"},
			{name: "long path prefix", in: "\\\\?\\C:\\Games", want: "C:\\Games"},
			{name: "long unc prefix", in: "\\\\?\\UNC\\server\\share\\games", want: "\\\\server\\share\\games"},
			{name: "unicode and spaces", in: "C:\\Игры\\Моя папка", want: "C:\\Игры\\Моя папка"},
			{name: "empty", in: "", wantErr: true},
			{name: "blank", in: "   ", wantErr: true},
			{name: "relative", in: "Games", wantErr: true},
			{name: "relative with separator", in: "Games\\Tools", wantErr: true},
			{name: "drive only", in: "C:", wantErr: true},
			{name: "drive relative", in: "C:Games", wantErr: true},
			{name: "nul character", in: "C:\\Games\x00", wantErr: true},
			{name: "too long", in: longPath, wantErr: true},
		}
	} else {
		cases = []testCase{
			{name: "plain folder", in: "/opt/games", want: "/opt/games"},
			{name: "trailing separator", in: "/opt/games/", want: "/opt/games"},
			{name: "surrounding spaces", in: "  /opt/games  ", want: "/opt/games"},
			{name: "dot element", in: "/opt/games/./sub", want: "/opt/games/sub"},
			{name: "dot dot element", in: "/opt/games/sub/../other", want: "/opt/games/other"},
			{name: "filesystem root", in: "/", want: "/"},
			{name: "unicode and spaces", in: "/opt/Игры/Моя папка", want: "/opt/Игры/Моя папка"},
			{name: "empty", in: "", wantErr: true},
			{name: "blank", in: "   ", wantErr: true},
			{name: "relative", in: "games", wantErr: true},
			{name: "relative with separator", in: "games/tools", wantErr: true},
			{name: "nul character", in: "/opt/games\x00", wantErr: true},
			{name: "too long", in: longPath, wantErr: true},
		}
	}

	for _, tc := range cases {
		got, err := normalizeExcludedPath(tc.in)
		switch {
		case tc.wantErr && err == nil:
			t.Errorf("%s: normalizeExcludedPath(%q) = %q, want an error", tc.name, tc.in, got)
		case !tc.wantErr && err != nil:
			t.Errorf("%s: normalizeExcludedPath(%q) returned an unexpected error: %v", tc.name, tc.in, err)
		case !tc.wantErr && got != tc.want:
			t.Errorf("%s: normalizeExcludedPath(%q) = %q, want %q", tc.name, tc.in, got, tc.want)
		}
	}
}

// TestNormalizeExcludePaths tests the normalization of the whole list:
// duplicates are removed case-insensitively (on Windows) and empty entries are
// dropped.
func TestNormalizeExcludePaths(t *testing.T) {
	var in, want []string
	if isWindows {
		in = []string{
			"D:\\Games",
			"D:\\Games\\",
			"d:\\games",
			"D:/Games/",
			"",
			"   ",
			"D:\\Games2",
			"D:\\Games2\\",
			"relative",
		}
		want = []string{"D:\\Games", "D:\\Games2", "relative"}
	} else {
		in = []string{
			"/srv/Games",
			"/srv/Games/",
			"/srv/games",
			"",
			"   ",
			"/srv/Games2",
			"/srv/Games2/",
			"relative",
		}
		// Unix is case sensitive, so the two spellings stay distinct.
		want = []string{"/srv/Games", "/srv/games", "/srv/Games2", "relative"}
	}

	if got := normalizeExcludePaths(in); !reflect.DeepEqual(got, want) {
		t.Errorf("normalizeExcludePaths(%#v) = %#v, want %#v", in, got, want)
	}

	// An empty input must result in an empty, non-nil list.
	if got := normalizeExcludePaths(nil); got == nil || len(got) != 0 {
		t.Errorf("normalizeExcludePaths(nil) = %#v, want an empty list", got)
	}
}

// TestMigrateExcludePaths tests the config migration that normalizes and
// deduplicates values coming from the config file ([]any) and from the API
// ([]string).
func TestMigrateExcludePaths(t *testing.T) {
	base := "/srv/Games"
	if isWindows {
		base = "D:\\Games"
	}

	// Values from the API are []string.
	got := migrateExcludePaths(nil, []string{base + testSeparator, "", "   ", strings.ToLower(base)})
	gotStrings, ok := got.([]string)
	if !ok {
		t.Fatalf("migrateExcludePaths() returned %T, want []string", got)
	}
	wantStrings := []string{base}
	if !pathMatchingIsCaseInsensitive {
		// Unix keeps the differently cased entry.
		wantStrings = []string{base, strings.ToLower(base)}
	}
	if !reflect.DeepEqual(gotStrings, wantStrings) {
		t.Errorf("migrateExcludePaths() = %#v, want %#v", gotStrings, wantStrings)
	}

	// Values from the config file are []any, entries that are not strings make
	// the migration leave the value alone, so that validation can report it.
	unexpected := []any{base + testSeparator, 42}
	if got := migrateExcludePaths(nil, unexpected); !reflect.DeepEqual(got, unexpected) {
		t.Errorf("migrateExcludePaths(%#v) = %#v, want it unchanged", unexpected, got)
	}

	// Unsupported values are returned unchanged.
	for _, value := range []any{"not a list", 42, nil, []int{1, 2}} {
		if got := migrateExcludePaths(nil, value); !reflect.DeepEqual(got, value) {
			t.Errorf("migrateExcludePaths(%#v) = %#v, want it unchanged", value, got)
		}
	}
}

// TestValidateExcludePaths tests the validation of the exclusion list.
func TestValidateExcludePaths(t *testing.T) {
	tmp := t.TempDir()
	folder := filepath.Join(tmp, "games")
	mustMkdirAll(t, folder)
	file := filepath.Join(tmp, "not-a-folder.exe")
	mustWriteFile(t, file)

	root := "/"
	longPath := root + strings.Repeat("a", maxExcludePathLength)
	if isWindows {
		root = "C:\\"
		longPath = "C:\\" + strings.Repeat("a", maxExcludePathLength)
	}

	// The limit itself is allowed, one entry more is not.
	atLimit := make([]string, maxExcludePathsEntries)
	for i := range atLimit {
		atLimit[i] = folder
	}
	tooMany := make([]string, maxExcludePathsEntries+1)
	for i := range tooMany {
		tooMany[i] = folder
	}

	// Filesystem roots are rejected on purpose: excluding a whole drive would
	// disable the privacy filter for every process on that drive.
	for _, tc := range []struct {
		name    string
		value   any
		wantErr string
	}{
		{name: "empty list", value: []string{}},
		{name: "nil list", value: []string(nil)},
		{name: "single folder", value: []string{folder}},
		{name: "blank entries are ignored", value: []string{"", "   ", folder}},
		{name: "limit is inclusive", value: atLimit},
		{name: "too many entries", value: tooMany, wantErr: "too many folders"},
		{name: "missing folder", value: []string{filepath.Join(tmp, "missing")}, wantErr: "does not exist"},
		{name: "file instead of folder", value: []string{file}, wantErr: "not a folder"},
		{name: "relative path", value: []string{filepath.Join("relative", "path")}, wantErr: "not absolute"},
		{name: "bare folder name", value: []string{"Games"}, wantErr: "not absolute"},
		{name: "nul character", value: []string{folder + "\x00"}, wantErr: "NUL"},
		{name: "too long path", value: []string{longPath}, wantErr: "too long"},
		{name: "filesystem root", value: []string{root}, wantErr: "filesystem roots cannot be excluded"},
		{name: "wrong value type", value: "not a list", wantErr: "expected a list of paths"},
	} {
		err := validateExcludePaths(tc.value)
		switch {
		case tc.wantErr == "" && err != nil:
			t.Errorf("%s: unexpected error: %v", tc.name, err)
		case tc.wantErr == "":
			// Valid value, nothing to check.
		case err == nil:
			t.Errorf("%s: expected an error containing %q, got nil", tc.name, tc.wantErr)
		case !strings.Contains(err.Error(), tc.wantErr):
			t.Errorf("%s: error %q does not contain %q", tc.name, err, tc.wantErr)
		}
	}
}

// TestIsExcludedProcessPath tests the matching of process paths against the
// exclusion list, including nested folders and folders with a similar prefix.
func TestIsExcludedProcessPath(t *testing.T) {
	tmp := t.TempDir()
	games := filepath.Join(tmp, "games")
	nested := filepath.Join(games, "tools", "deep")
	similar := filepath.Join(tmp, "games2")
	unicodeFolder := filepath.Join(tmp, "Игры", "Моя папка")
	spaceFolder := filepath.Join(tmp, "with space")
	mustMkdirAll(t, nested)
	mustMkdirAll(t, similar)
	mustMkdirAll(t, unicodeFolder)
	mustMkdirAll(t, spaceFolder)

	setExcludePathsForTest(t, []string{
		games,
		games + testSeparator, // A trailing separator must not matter.
		unicodeFolder,
		spaceFolder,
		"",         // Empty entries are ignored.
		"   ",      // Blank entries are ignored.
		"relative", // Relative entries are ignored.
	})

	for _, tc := range []struct {
		name string
		path string
		want bool
	}{
		{name: "direct child", path: filepath.Join(games, "game.exe"), want: true},
		{name: "nested child", path: filepath.Join(nested, "tool.exe"), want: true},
		{name: "similar prefix", path: filepath.Join(similar, "game.exe"), want: false},
		{name: "outside", path: filepath.Join(tmp, "other", "app.exe"), want: false},
		{name: "excluded folder itself", path: games, want: false},
		{name: "parent folder", path: filepath.Join(tmp, "app.exe"), want: false},
		{name: "unicode folder", path: filepath.Join(unicodeFolder, "app.exe"), want: true},
		{name: "folder with spaces", path: filepath.Join(spaceFolder, "app.exe"), want: true},
		{name: "empty path", path: "", want: false},
	} {
		if got := isExcludedProcessPath(tc.path); got != tc.want {
			t.Errorf("%s: isExcludedProcessPath(%q) = %v, want %v", tc.name, tc.path, got, tc.want)
		}
	}
}

// TestIsExcludedProcessPathNormalization tests that separators, separators with
// trailing slashes, case and the Windows long path prefix do not affect
// matching.
func TestIsExcludedProcessPathNormalization(t *testing.T) {
	tmp := t.TempDir()
	games := filepath.Join(tmp, "Games")
	process := filepath.Join(games, "Sub", "app.exe")
	mustMkdirAll(t, filepath.Dir(process))

	for _, entry := range []string{
		games,
		games + testSeparator,
		games + testSeparator + testSeparator,
		"  " + games + "  ",
	} {
		setExcludePathsForTest(t, []string{entry})
		if !isExcludedProcessPath(process) {
			t.Errorf("excluded entry %q did not match %q", entry, process)
		}
	}

	// On Windows the case of the entry and of the process path is irrelevant.
	setExcludePathsForTest(t, []string{strings.ToLower(games)})
	if got := isExcludedProcessPath(strings.ToUpper(process)); got != pathMatchingIsCaseInsensitive {
		t.Errorf("different case matched with %v, want %v", got, pathMatchingIsCaseInsensitive)
	}

	if !isWindows {
		return
	}

	// Forward slashes are normalized on Windows.
	setExcludePathsForTest(t, []string{strings.ReplaceAll(games, "\\", "/")})
	if !isExcludedProcessPath(strings.ReplaceAll(process, "\\", "/")) {
		t.Errorf("forward slashes did not match %q", process)
	}

	// The Windows long path prefix is stripped before matching.
	setExcludePathsForTest(t, []string{games})
	if !isExcludedProcessPath("\\\\?\\" + process) {
		t.Errorf("long path prefix did not match %q", process)
	}
}

// TestIsExcludedProcessPathPrefixesAndRoots tests similar prefixes and
// filesystem roots.
func TestIsExcludedProcessPathPrefixesAndRoots(t *testing.T) {
	if isWindows {
		setExcludePathsForTest(t, []string{"C:\\Games"})
		if isExcludedProcessPath("C:\\Games2\\a.exe") {
			t.Error("C:\\Games must not match C:\\Games2\\a.exe")
		}
		if isExcludedProcessPath("C:\\Game\\a.exe") {
			t.Error("C:\\Games must not match C:\\Game\\a.exe")
		}
		if !isExcludedProcessPath("C:\\Games\\a.exe") {
			t.Error("C:\\Games must match C:\\Games\\a.exe")
		}

		// Excluding a drive root matches everything on that drive.
		setExcludePathsForTest(t, []string{"C:\\"})
		for _, path := range []string{
			"C:\\Windows\\System32\\cmd.exe",
			"c:/windows/system32/cmd.exe",
			"C:\\Games\\a.exe",
		} {
			if !isExcludedProcessPath(path) {
				t.Errorf("excluded drive root did not match %q", path)
			}
		}
		if isExcludedProcessPath("D:\\Games\\a.exe") {
			t.Error("C:\\ must not match D:\\Games\\a.exe")
		}

		// UNC share roots match their content, too.
		setExcludePathsForTest(t, []string{"\\\\server\\share\\"})
		if !isExcludedProcessPath("\\\\server\\share\\games\\a.exe") {
			t.Error("UNC share root did not match its content")
		}

		return
	}

	setExcludePathsForTest(t, []string{"/opt/games"})
	if isExcludedProcessPath("/opt/games2/a.exe") {
		t.Error("/opt/games must not match /opt/games2/a.exe")
	}
	if !isExcludedProcessPath("/opt/games/a.exe") {
		t.Error("/opt/games must match /opt/games/a.exe")
	}

	setExcludePathsForTest(t, []string{"/"})
	if !isExcludedProcessPath("/bin/sh") {
		t.Error("excluded filesystem root did not match /bin/sh")
	}
	if !isExcludedProcessPath("/opt/games/a.exe") {
		t.Error("excluded filesystem root did not match /opt/games/a.exe")
	}
}

// TestIsExcludedProcessPathEmptyList tests that an empty list matches nothing.
func TestIsExcludedProcessPathEmptyList(t *testing.T) {
	setExcludePathsForTest(t, nil)

	if isExcludedProcessPath("/some/where/app.exe") {
		t.Error("expected no match with an empty exclusion list")
	}
	if isExcludedProcessPath("") {
		t.Error("expected no match for an empty path")
	}

	setExcludePathsForTest(t, []string{})

	if isExcludedProcessPath("/some/where/app.exe") {
		t.Error("expected no match with an empty exclusion list")
	}
}

// TestExcludePathsOptionWiring tests that the registered option is wired to the
// migration and to the validation function, and that the validation error
// reaches the caller of the config API (the UI shows this text).
func TestExcludePathsOptionWiring(t *testing.T) {
	if err := registerExcludePathsOption(); err != nil {
		t.Fatalf("failed to register the option: %v", err)
	}

	option, err := config.GetOption(CfgOptionExcludePathsKey)
	if err != nil {
		t.Fatalf("failed to get the registered option: %v", err)
	}

	tmp := t.TempDir()

	// The API sends a list of values that is normalized before validation.
	if err := option.ValidateValue([]any{tmp + testSeparator, "", "   ", tmp}); err != nil {
		t.Errorf("unexpected error for a valid value: %v", err)
	}

	// The same value coming from the config file is decoded as []any and must
	// pass the config level validation, too.
	validationErrors, _, containsUnknown := config.ValidateConfig(map[string]any{
		CfgOptionExcludePathsKey: []any{tmp + testSeparator, "", "   ", tmp},
	})
	if len(validationErrors) != 0 {
		t.Errorf("unexpected validation errors for a valid config: %v", validationErrors)
	}
	if containsUnknown {
		t.Error("unexpected unknown config keys")
	}

	// A folder that does not exist is rejected with a readable message.
	err = option.ValidateValue([]any{filepath.Join(tmp, "missing")})
	if err == nil {
		t.Fatal("expected an error for a folder that does not exist")
	}
	if !strings.Contains(err.Error(), "does not exist") {
		t.Errorf("error %q does not explain the problem", err)
	}

	// A file instead of a folder is rejected, too.
	file := filepath.Join(tmp, "app.exe")
	mustWriteFile(t, file)
	err = option.ValidateValue([]any{file})
	if err == nil {
		t.Fatal("expected an error for a file instead of a folder")
	}
	if !strings.Contains(err.Error(), "not a folder") {
		t.Errorf("error %q does not explain the problem", err)
	}
}

// TestFilesystemRootExclusionsAreDisabled documents the decision that whole
// filesystem roots cannot be excluded, because that would disable the privacy
// filter for every process on the drive. Matching still handles roots
// correctly (see TestIsExcludedProcessPathPrefixesAndRoots), but the validation
// never lets a root be stored.
func TestFilesystemRootExclusionsAreDisabled(t *testing.T) {
	if allowRootExclusions {
		t.Fatal("filesystem root exclusions must stay disabled, they switch the filter off for a whole drive")
	}

	roots := []string{"/"}
	if isWindows {
		roots = []string{"C:\\", "\\\\server\\share\\"}
	}

	for _, root := range roots {
		err := validateExcludePaths([]string{root})
		if err == nil {
			t.Errorf("filesystem root %q must be rejected", root)
			continue
		}
		if !strings.Contains(err.Error(), "filesystem roots cannot be excluded") {
			t.Errorf("error for %q = %q, want it to mention excluded filesystem roots", root, err)
		}
	}
}

// TestIsExcludedPathRoot tests the detection of filesystem roots.
func TestIsExcludedPathRoot(t *testing.T) {
	type testCase struct {
		path string
		want bool
	}

	var cases []testCase
	if isWindows {
		cases = []testCase{
			{path: "C:\\", want: true},
			{path: "\\", want: true},
			{path: "D:\\Games", want: false},
			{path: "C:\\Games", want: false},
			{path: ".", want: false},
			{path: "\\\\server\\share", want: true},
			{path: "\\\\server\\share\\", want: true},
			{path: "\\\\server\\share\\folder", want: false},
		}
	} else {
		cases = []testCase{
			{path: "/", want: true},
			{path: "//", want: true},
			{path: "/opt/games", want: false},
			{path: ".", want: false},
		}
	}

	for _, tc := range cases {
		if got := isExcludedPathRoot(tc.path); got != tc.want {
			t.Errorf("isExcludedPathRoot(%q) = %v, want %v", tc.path, got, tc.want)
		}
	}
}

// testConfigInstance implements the minimal instance interface that the config
// module needs.
type testConfigInstance struct {
	dataDir string
}

// DataDir returns the directory that holds the configuration file.
func (i testConfigInstance) DataDir() string {
	return i.dataDir
}

// SetCmdLineOperation implements the config instance interface.
func (i testConfigInstance) SetCmdLineOperation(_ func() error) {}

// testLoadError returns a validation error for the exclusion list, as it is
// recorded while loading an invalid configuration.
func testLoadError() *config.ValidationError {
	return &config.ValidationError{
		Option: &config.Option{Key: CfgOptionExcludePathsKey},
		Err:    errors.New("test error"),
	}
}

// configFileExcludePaths reads the raw list of excluded folders from the config
// file in the given data directory.
func configFileExcludePaths(t *testing.T, dataDir string) (paths []string, found bool) {
	t.Helper()

	data, err := os.ReadFile(filepath.Join(dataDir, "config.json"))
	if err != nil {
		t.Fatalf("failed to read config file: %v", err)
	}

	values, err := config.JSONToMap(data)
	if err != nil {
		t.Fatalf("failed to parse config file: %v", err)
	}

	rawValue, found := values[CfgOptionExcludePathsKey]
	if !found {
		return nil, false
	}

	rawEntries, ok := rawValue.([]interface{})
	if !ok {
		t.Fatalf("value of %s = %#v, want a list", CfgOptionExcludePathsKey, rawValue)
	}

	paths = make([]string, 0, len(rawEntries))
	for _, rawEntry := range rawEntries {
		entry, ok := rawEntry.(string)
		if !ok {
			t.Fatalf("entry of %s = %#v, want a string", CfgOptionExcludePathsKey, rawEntry)
		}
		paths = append(paths, entry)
	}

	return paths, true
}

// TestHasExcludePathsLoadError tests the detection of a load error of the
// exclusion list.
func TestHasExcludePathsLoadError(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name       string
		loadErrors []*config.ValidationError
		want       bool
	}{
		{name: "no errors", loadErrors: nil, want: false},
		{name: "nil entry", loadErrors: []*config.ValidationError{nil}, want: false},
		{name: "nil option", loadErrors: []*config.ValidationError{{}}, want: false},
		{
			name:       "other option",
			loadErrors: []*config.ValidationError{{Option: &config.Option{Key: "filter/enable"}}},
			want:       false,
		},
		{
			name:       "exclusion list",
			loadErrors: []*config.ValidationError{testLoadError()},
			want:       true,
		},
	}

	for _, tc := range tests {
		if got := hasExcludePathsLoadError(tc.loadErrors); got != tc.want {
			t.Errorf("hasExcludePathsLoadError(%v) = %v, want %v", tc.name, got, tc.want)
		}
	}
}

// TestSurvivingExcludePaths tests the split of a rejected list into usable and
// dropped entries.
func TestSurvivingExcludePaths(t *testing.T) {
	t.Parallel()

	dataDir := t.TempDir()
	present := filepath.Join(dataDir, "present")
	mustMkdirAll(t, present)
	vanished := filepath.Join(dataDir, "vanished")
	regularFile := filepath.Join(dataDir, "notes.txt")
	mustWriteFile(t, regularFile)

	root := "/"
	relative := "relative/folder"
	if isWindows {
		root = "C:\\"
		relative = "relative\\folder"
	}

	tests := []struct {
		name        string
		in          []string
		wantKept    []string
		wantDropped []string
	}{
		{
			name:     "everything exists",
			in:       []string{present},
			wantKept: []string{present},
		},
		{
			name:        "vanished folder",
			in:          []string{present, vanished},
			wantKept:    []string{present},
			wantDropped: []string{vanished},
		},
		{
			name:        "every folder vanished",
			in:          []string{vanished, filepath.Join(dataDir, "also-vanished")},
			wantKept:    []string{},
			wantDropped: []string{vanished, filepath.Join(dataDir, "also-vanished")},
		},
		{
			name:        "file instead of folder",
			in:          []string{regularFile},
			wantKept:    []string{},
			wantDropped: []string{regularFile},
		},
		{
			name:     "empty entries are ignored",
			in:       []string{"", "   ", present},
			wantKept: []string{present},
		},
		{
			name:        "filesystem root",
			in:          []string{root},
			wantKept:    []string{},
			wantDropped: []string{root},
		},
		{
			name:        "relative path",
			in:          []string{relative},
			wantKept:    []string{},
			wantDropped: []string{relative},
		},
		{
			name:     "duplicates",
			in:       []string{present, present},
			wantKept: []string{present},
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			kept, dropped := survivingExcludePaths(tc.in)

			if !sameStrings(kept, tc.wantKept) {
				t.Errorf("kept = %#v, want %#v", kept, tc.wantKept)
			}
			if !sameStrings(dropped, tc.wantDropped) {
				t.Errorf("dropped = %#v, want %#v", dropped, tc.wantDropped)
			}
			if kept == nil {
				t.Error("kept must never be nil")
			}
		})
	}
}

// sameStrings compares two string slices, treating nil and empty as equal.
func sameStrings(got, want []string) bool {
	if len(got) != len(want) {
		return false
	}
	for pos := range got {
		if got[pos] != want[pos] {
			return false
		}
	}
	return true
}

// TestRepairExcludePaths tests the decision logic of the startup repair,
// including the cases where nothing may be written.
func TestRepairExcludePaths(t *testing.T) {
	t.Parallel()

	dataDir := t.TempDir()
	present := filepath.Join(dataDir, "present")
	mustMkdirAll(t, present)
	vanished := filepath.Join(dataDir, "vanished")

	tests := []struct {
		name             string
		loadErrors       []*config.ValidationError
		rawPaths         []string
		persistFails     bool
		wantKept         []string
		wantDropped      []string
		wantWrite        bool
		wantPersistedNil bool
		wantRepaired     bool
		wantErr          bool
	}{
		{
			name:     "no load errors, nothing is touched",
			rawPaths: []string{present, vanished},
		},
		{
			name:         "vanished folder is dropped",
			loadErrors:   []*config.ValidationError{testLoadError()},
			rawPaths:     []string{present, vanished},
			wantKept:     []string{present},
			wantDropped:  []string{vanished},
			wantWrite:    true,
			wantRepaired: true,
		},
		{
			name:             "all folders vanished, empty list is stored",
			loadErrors:       []*config.ValidationError{testLoadError()},
			rawPaths:         []string{vanished},
			wantKept:         []string{},
			wantDropped:      []string{vanished},
			wantWrite:        true,
			wantPersistedNil: true,
			wantRepaired:     true,
		},
		{
			name:       "known value is already fine, nothing is written",
			loadErrors: []*config.ValidationError{testLoadError()},
			rawPaths:   []string{present},
		},
		{
			name:       "rejected value is unknown",
			loadErrors: []*config.ValidationError{testLoadError()},
			rawPaths:   nil,
			wantErr:    true,
		},
		{
			name:         "writing the repaired value fails",
			loadErrors:   []*config.ValidationError{testLoadError()},
			rawPaths:     []string{present, vanished},
			persistFails: true,
			wantDropped:  []string{vanished},
			wantErr:      true,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			var persisted [][]string

			persist := func(paths []string) error {
				persisted = append(persisted, paths)
				if tc.persistFails {
					return errors.New("test: writing the config failed")
				}
				return nil
			}

			repaired := 0
			onRepaired := func(kept, dropped []string) {
				repaired++
			}

			kept, dropped, err := repairExcludePaths(tc.loadErrors, tc.rawPaths, persist, onRepaired)

			if tc.wantErr != (err != nil) {
				t.Fatalf("error = %v, want error = %v", err, tc.wantErr)
			}
			// Persisting is attempted exactly when there is something to
			// repair; the write itself may still fail.
			wantPersist := tc.wantWrite || tc.persistFails
			switch {
			case wantPersist && len(persisted) != 1:
				t.Fatalf("persist was called %d times, want 1", len(persisted))
			case !wantPersist && len(persisted) != 0:
				t.Fatalf("persist was called %d times, want 0", len(persisted))
			}
			if !sameStrings(kept, tc.wantKept) {
				t.Errorf("kept = %#v, want %#v", kept, tc.wantKept)
			}
			if !sameStrings(dropped, tc.wantDropped) {
				t.Errorf("dropped = %#v, want %#v", dropped, tc.wantDropped)
			}
			if tc.wantPersistedNil && len(persisted) == 1 && persisted[0] == nil {
				t.Error("the persisted list must not be nil")
			}
			// The callback runs only after a repair was actually written.
			wantRepaired := 0
			if tc.wantRepaired {
				wantRepaired = 1
			}
			if repaired != wantRepaired {
				t.Errorf("onRepaired was called %d times, want %d", repaired, wantRepaired)
			}
		})
	}
}

// TestExcludePathsStartupRepair tests the whole startup repair against a real
// config module. It is not parallel, because the config module can only be
// initialized once per process.
func TestExcludePathsStartupRepair(t *testing.T) {

	dataDir := t.TempDir()
	present := filepath.Join(dataDir, "present")
	mustMkdirAll(t, present)
	vanished := filepath.Join(dataDir, "vanished")

	// Write a configuration with one valid and one vanished folder.
	configFile := filepath.Join(dataDir, "config.json")
	initialConfig := fmt.Sprintf(`{"filter":{"excludePaths":[%q,%q]}}`, present, vanished)
	if err := os.WriteFile(configFile, []byte(initialConfig), 0o600); err != nil {
		t.Fatalf("failed to write test config file: %v", err)
	}

	cfg, err := config.New(testConfigInstance{dataDir: dataDir})
	if err != nil {
		t.Fatalf("failed to create the config module: %v", err)
	}
	if err := registerExcludePathsOption(); err != nil {
		t.Fatalf("failed to register the exclusion list option: %v", err)
	}

	// The notifications module must be created before the config module starts,
	// because it registers its own config options. It starts after the config
	// module, exactly like in the real service - and therefore creates the
	// notification for the invalid setting before the firewall repairs it.
	notificationsModule, err := notifications.New(struct{}{})
	if err != nil {
		t.Fatalf("failed to create the notifications module: %v", err)
	}

	if err := cfg.Start(); err != nil {
		t.Fatalf("failed to start the config module: %v", err)
	}
	if err := notificationsModule.Start(); err != nil {
		t.Fatalf("failed to start the notifications module: %v", err)
	}

	// The whole list is rejected while loading the configuration.
	if !hasExcludePathsLoadError(config.GetLoadedConfigValidationErrors()) {
		t.Fatalf("expected a validation error for %s after loading the config", CfgOptionExcludePathsKey)
	}
	if active := config.Concurrent.GetAsStringArray(CfgOptionExcludePathsKey, nil)(); len(active) != 0 {
		t.Fatalf("active value = %#v, want the default (empty) list", active)
	}

	// The notifications module reported the invalid setting.
	if notifications.Get(excludePathsNotificationID) == nil {
		t.Fatalf("expected the notification %q to exist", excludePathsNotificationID)
	}

	// The notifications module also raised a module state that asks the user to
	// update the invalid settings.
	if !hasModuleState(notificationsModule, configValidationStateID) {
		t.Fatalf("expected the module state %q to exist", configValidationStateID)
	}

	// Repair the list: only the folder that still exists may survive.
	repairExcludePathsOnStartup()

	active := config.Concurrent.GetAsStringArray(CfgOptionExcludePathsKey, nil)()
	if !sameStrings(active, []string{present}) {
		t.Fatalf("active value = %#v, want %#v", active, []string{present})
	}
	stored, found := configFileExcludePaths(t, dataDir)
	if !found {
		t.Fatal("the option was removed from the config file")
	}
	if !sameStrings(stored, []string{present}) {
		t.Fatalf("stored value = %#v, want %#v", stored, []string{present})
	}
	// The repaired list must load without errors on the next start.
	if err := validateExcludePaths(stored); err != nil {
		t.Fatalf("the repaired list is not valid: %v", err)
	}

	// The stale notification of the invalid setting was removed again.
	if notifications.Get(excludePathsNotificationID) != nil {
		t.Error("the notification of the invalid setting was not removed")
	}

	// The module state about invalid settings is gone as well: our option was the
	// only one that failed to load and it has just been repaired.
	if hasModuleState(notificationsModule, configValidationStateID) {
		t.Errorf("the module state %q was not removed after the repair", configValidationStateID)
	}

	// The surviving folder is still excluded, the vanished one is not.
	if !isExcludedProcessPath(filepath.Join(present, "app.exe")) {
		t.Error("the process of the surviving folder is not excluded anymore")
	}
	if isExcludedProcessPath(filepath.Join(vanished, "app.exe")) {
		t.Error("the process of the vanished folder must not be excluded anymore")
	}

	// A second call must neither write nor log: the config file stays as it is.
	beforeData, err := os.ReadFile(configFile)
	if err != nil {
		t.Fatalf("failed to read the config file: %v", err)
	}
	beforeInfo, err := os.Stat(configFile)
	if err != nil {
		t.Fatalf("failed to stat the config file: %v", err)
	}

	repairExcludePathsOnStartup()

	afterData, err := os.ReadFile(configFile)
	if err != nil {
		t.Fatalf("failed to read the config file: %v", err)
	}
	afterInfo, err := os.Stat(configFile)
	if err != nil {
		t.Fatalf("failed to stat the config file: %v", err)
	}
	if !bytes.Equal(beforeData, afterData) {
		t.Errorf("the config file changed on the second repair: %q", afterData)
	}
	if !beforeInfo.ModTime().Equal(afterInfo.ModTime()) {
		t.Error("the config file was rewritten on the second repair")
	}

	// The second call above did not repair anything, so it must not have removed
	// a notification either.
	notifications.NotifyError(excludePathsNotificationID, "test decoy", "test decoy")
	if notifications.Get(excludePathsNotificationID) == nil {
		t.Fatal("failed to create the decoy notification")
	}

	repairExcludePathsOnStartup()

	if notifications.Get(excludePathsNotificationID) == nil {
		t.Error("the notification was removed although nothing was repaired")
	}

	// When every folder vanished, an empty list is stored, so that the option
	// does not disappear from the config file on the next save.
	if err := persistExcludedPaths([]string{vanished}); err == nil {
		t.Fatal("setting a vanished folder must fail")
	}

	repairExcludePathsOnStartup()

	if active = config.Concurrent.GetAsStringArray(CfgOptionExcludePathsKey, nil)(); len(active) != 0 {
		t.Fatalf("active value = %#v, want an empty list", active)
	}
	stored, found = configFileExcludePaths(t, dataDir)
	if !found {
		t.Fatal("the option was removed from the config file")
	}
	if len(stored) != 0 {
		t.Fatalf("stored value = %#v, want an empty list", stored)
	}

	// This repair dropped the last folder, so the decoy notification is gone too.
	if notifications.Get(excludePathsNotificationID) != nil {
		t.Error("the notification was not removed after the last folder was dropped")
	}
}

func TestHasOnlyExcludePathsLoadErrors(t *testing.T) {
	otherOption := &config.Option{Key: "core/devMode", Name: "Dev Mode"}
	ours := &config.Option{Key: CfgOptionExcludePathsKey, Name: "Excluded Folders"}

	for _, tc := range []struct {
		name string
		errs []*config.ValidationError
		want bool
	}{
		{name: "no errors", errs: nil, want: false},
		{name: "only ours", errs: []*config.ValidationError{{Option: ours, Err: errors.New("bad")}}, want: true},
		{name: "two of ours", errs: []*config.ValidationError{{Option: ours}, {Option: ours}}, want: true},
		{name: "ours and another one", errs: []*config.ValidationError{{Option: ours}, {Option: otherOption}}, want: false},
		{name: "another one only", errs: []*config.ValidationError{{Option: otherOption}}, want: false},
		{name: "nil entries are skipped", errs: []*config.ValidationError{nil, {Option: ours}, nil}, want: true},
		{name: "entry without option is skipped", errs: []*config.ValidationError{{Err: errors.New("x")}, {Option: ours}}, want: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := hasOnlyExcludePathsLoadErrors(tc.errs); got != tc.want {
				t.Fatalf("hasOnlyExcludePathsLoadErrors() = %v, want %v", got, tc.want)
			}
		})
	}
}

// hasModuleState reports whether the given notifications module currently has a
// module state with the given id.
func hasModuleState(module *notifications.Notifications, id string) bool {
	if module == nil || module.States() == nil {
		return false
	}
	for _, state := range module.States().Export().States {
		if state.ID == id {
			return true
		}
	}

	return false
}
