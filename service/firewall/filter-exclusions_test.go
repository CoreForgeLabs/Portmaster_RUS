package firewall

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"reflect"
	"runtime"
	"strings"
	"testing"
	"time"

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
			{name: "long unc prefix lowercase", in: "\\\\?\\unc\\server\\share\\games", want: "\\\\server\\share\\games"},
			{name: "long path with dot dot", in: "\\\\?\\C:\\Games\\Sub\\..\\Other", want: "C:\\Games\\Other"},
			{name: "trailing dot", in: "C:\\Games.", want: "C:\\Games"},
			{name: "trailing dot and space in an element", in: "C:\\Games. \\Sub", want: "C:\\Games\\Sub"},
			{name: "long path prefix keeps literal trailing dot", in: "\\\\?\\C:\\Games.", want: "C:\\Games."},
			{name: "cyrillic path within the character limit", in: "C:\\" + strings.Repeat("ж", 600), want: "C:\\" + strings.Repeat("ж", 600)},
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

// TestExcludePathsErrorCodes verifies that every rejected entry carries a
// stable, machine readable code and its parameters, so that the user interface
// can show a translated message instead of the English text of the core. The
// English message itself must not change: older clients show it as it is.
func TestExcludePathsErrorCodes(t *testing.T) {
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

	tooMany := make([]string, maxExcludePathsEntries+1)
	for i := range tooMany {
		tooMany[i] = folder
	}

	missing := filepath.Join(tmp, "missing")
	relative := filepath.Join("relative", "path")

	for _, tc := range []struct {
		name string
		// value is the list that is validated.
		value []string
		// wantCode is the code that the error must carry.
		wantCode config.ValidationErrorCode
		// wantText is a part of the human readable message, which must stay.
		wantText string
		// wantPath is the path that the code must carry, if any.
		wantPath string
		// wantEntry is the entry number that the code must carry, if any.
		wantEntry string
		// wantLimit is the limit that the code must carry, if any.
		wantLimit string
	}{
		{
			name:      "missing folder",
			value:     []string{missing},
			wantCode:  config.CodeNotExists,
			wantText:  "folder does not exist",
			wantPath:  missing,
			wantEntry: "1",
		},
		{
			name:      "file instead of folder",
			value:     []string{file},
			wantCode:  config.CodeNotDir,
			wantText:  "path is a file, not a folder",
			wantPath:  file,
			wantEntry: "1",
		},
		{
			name:      "relative path",
			value:     []string{relative},
			wantCode:  config.CodeNotAbsolute,
			wantText:  "path is not absolute",
			wantPath:  relative,
			wantEntry: "1",
		},
		{
			name:      "filesystem root",
			value:     []string{root},
			wantCode:  config.CodeIsRoot,
			wantText:  "filesystem roots cannot be excluded",
			wantPath:  root,
			wantEntry: "1",
		},
		{
			name:      "too long path",
			value:     []string{longPath},
			wantCode:  config.CodeTooLong,
			wantText:  "path is too long",
			wantPath:  longPath,
			wantLimit: fmt.Sprint(maxExcludePathLength),
		},
		{
			name:      "too many entries",
			value:     tooMany,
			wantCode:  config.CodeTooMany,
			wantText:  "too many folders",
			wantLimit: fmt.Sprint(maxExcludePathsEntries),
		},
		{
			name:      "second entry is reported",
			value:     []string{folder, missing},
			wantCode:  config.CodeNotExists,
			wantText:  "folder does not exist",
			wantPath:  missing,
			wantEntry: "2",
		},
	} {
		err := validateExcludePaths(tc.value)
		if err == nil {
			t.Errorf("%s: expected an error", tc.name)
			continue
		}

		// The English message stays as it is.
		if !strings.Contains(err.Error(), tc.wantText) {
			t.Errorf("%s: error %q does not contain %q", tc.name, err, tc.wantText)
		}

		// The error carries the code and its parameters.
		code, params, ok := config.ExtractValidationCode(err)
		if !ok {
			t.Errorf("%s: error %q has no code", tc.name, err)
			continue
		}
		if code != tc.wantCode {
			t.Errorf("%s: code = %q, want %q", tc.name, code, tc.wantCode)
		}
		if tc.wantPath != "" && params[config.ParamPath] != tc.wantPath {
			t.Errorf("%s: path parameter = %q, want %q", tc.name, params[config.ParamPath], tc.wantPath)
		}
		if tc.wantEntry != "" && params[config.ParamEntry] != tc.wantEntry {
			t.Errorf("%s: entry parameter = %q, want %q", tc.name, params[config.ParamEntry], tc.wantEntry)
		}
		if tc.wantLimit != "" && params[config.ParamLimit] != tc.wantLimit {
			t.Errorf("%s: limit parameter = %q, want %q", tc.name, params[config.ParamLimit], tc.wantLimit)
		}

		// The code travels as a tag at the end of the message, which is the only
		// place the WebSocket API has for it. The client cuts the tag off and
		// translates the code, so the tag must survive a round trip.
		tagged := err.Error() + config.EncodeValidationCodeTag(code, params)
		text, parsedCode, parsedParams, taggedOK := config.SplitValidationCodeTag(tagged)
		if !taggedOK {
			t.Errorf("%s: the code tag of %q was not recognized", tc.name, tagged)
			continue
		}
		if text != err.Error() {
			t.Errorf("%s: the text without the tag = %q, want %q", tc.name, text, err.Error())
		}
		if parsedCode != tc.wantCode {
			t.Errorf("%s: parsed code = %q, want %q", tc.name, parsedCode, tc.wantCode)
		}
		if len(parsedParams) != len(params) {
			t.Errorf("%s: parsed parameters = %#v, want %#v", tc.name, parsedParams, params)
		}
	}

	// Values that are not a list at all have no code: there is nothing to
	// translate, the message stays as it was.
	err := validateExcludePaths("not a list")
	if err == nil {
		t.Fatal("a string must not be accepted")
	}
	if _, _, ok := config.ExtractValidationCode(err); ok {
		t.Errorf("error %q has a code, want none", err)
	}
}

// TestNormalizeExcludedPathErrorCodes verifies the codes of the errors that are
// returned while normalizing a single path.
func TestNormalizeExcludedPathErrorCodes(t *testing.T) {
	longPath := "/" + strings.Repeat("a", maxExcludePathLength)
	if isWindows {
		longPath = "C:\\" + strings.Repeat("a", maxExcludePathLength)
	}

	for _, tc := range []struct {
		name      string
		path      string
		wantCode  config.ValidationErrorCode
		wantText  string
		wantLimit string
		wantParam bool
	}{
		{
			name:     "empty path",
			path:     "   ",
			wantCode: config.CodeEmpty,
			wantText: "path is empty",
		},
		{
			name:     "nul character",
			path:     "/some/folder\x00",
			wantCode: config.CodeInvalidChars,
			wantText: "NUL",
		},
		{
			name:      "relative path",
			path:      "Games",
			wantCode:  config.CodeNotAbsolute,
			wantText:  "path is not absolute",
			wantParam: true,
		},
		{
			name:      "too long path",
			path:      longPath,
			wantCode:  config.CodeTooLong,
			wantText:  "path is too long",
			wantLimit: fmt.Sprint(maxExcludePathLength),
		},
	} {
		_, err := normalizeExcludedPath(tc.path)
		if err == nil {
			t.Errorf("%s: expected an error", tc.name)
			continue
		}
		if !strings.Contains(err.Error(), tc.wantText) {
			t.Errorf("%s: error %q does not contain %q", tc.name, err, tc.wantText)
		}

		code, params, ok := config.ExtractValidationCode(err)
		if !ok {
			t.Errorf("%s: error %q has no code", tc.name, err)
			continue
		}
		if code != tc.wantCode {
			t.Errorf("%s: code = %q, want %q", tc.name, code, tc.wantCode)
		}
		if tc.wantLimit != "" && params[config.ParamLimit] != tc.wantLimit {
			t.Errorf("%s: limit parameter = %q, want %q", tc.name, params[config.ParamLimit], tc.wantLimit)
		}
		if tc.wantParam && params[config.ParamPath] == "" {
			t.Errorf("%s: the path parameter is missing: %#v", tc.name, params)
		}
		if tc.wantCode == config.CodeInvalidChars {
			// A path with a NUL character must never become a parameter: it would
			// end up in a message that is sent over the API.
			if _, hasPath := params[config.ParamPath]; hasPath {
				t.Errorf("%s: the invalid path was passed as a parameter: %#v", tc.name, params)
			}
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

// allStoredConfigValues reads the whole configuration file as a flat map, so
// that a test can check that a repair did not touch any other setting.
func allStoredConfigValues(t *testing.T, dataDir string) map[string]interface{} {
	t.Helper()

	data, err := os.ReadFile(filepath.Join(dataDir, "config.json"))
	if err != nil {
		t.Fatalf("failed to read the config file: %v", err)
	}

	values, err := config.JSONToMap(data)
	if err != nil {
		t.Fatalf("failed to parse the config file: %v", err)
	}

	return values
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

// TestSurvivingExcludePaths tests the split of a rejected list into the entries
// that can be stored again and the entries that have to be dropped.
//
// The split is structural only: it must never touch the filesystem, because it
// runs while the service starts and a folder on an unavailable network share
// would block the start. Folders that vanished from disk therefore survive, they
// simply never match a process path and do no harm.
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

	// A list with more entries than the limit: the repair must cut it down,
	// otherwise the repaired list would be rejected again and could never be
	// stored.
	oversize := make([]string, 0, maxExcludePathsEntries+3)
	for pos := 0; pos < maxExcludePathsEntries+3; pos++ {
		folder := filepath.Join(dataDir, fmt.Sprintf("folder-%02d", pos))
		mustMkdirAll(t, folder)
		oversize = append(oversize, folder)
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
			name:     "vanished folder is kept (structural only)",
			in:       []string{present, vanished},
			wantKept: []string{present, vanished},
		},
		{
			name:     "file instead of folder is kept (structural only)",
			in:       []string{regularFile},
			wantKept: []string{regularFile},
		},
		{
			name:     "empty entries are ignored",
			in:       []string{"", "   ", present},
			wantKept: []string{present},
		},
		{
			name:        "filesystem root",
			in:          []string{root, present},
			wantKept:    []string{present},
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
		{
			name:        "too many entries are cut down",
			in:          oversize,
			wantKept:    oversize[:maxExcludePathsEntries],
			wantDropped: oversize[maxExcludePathsEntries:],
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

	// The repaired list must be valid again, otherwise it could never be saved.
	kept, dropped := survivingExcludePaths(oversize)
	if len(kept) != maxExcludePathsEntries {
		t.Fatalf("kept %d entries, want %d", len(kept), maxExcludePathsEntries)
	}
	if len(dropped) != 3 {
		t.Fatalf("dropped %d entries, want 3", len(dropped))
	}
	if err := validateExcludePaths(kept); err != nil {
		t.Errorf("the repaired list is still invalid: %v", err)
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

	root := "/"
	if isWindows {
		root = "C:\\"
	}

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
			name:         "filesystem root is dropped",
			loadErrors:   []*config.ValidationError{testLoadError()},
			rawPaths:     []string{root, present},
			wantKept:     []string{present},
			wantDropped:  []string{root},
			wantWrite:    true,
			wantRepaired: true,
		},
		{
			name:             "all folders are invalid, empty list is stored",
			loadErrors:       []*config.ValidationError{testLoadError()},
			rawPaths:         []string{root},
			wantKept:         []string{},
			wantDropped:      []string{root},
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
			rawPaths:     []string{present, root},
			persistFails: true,
			wantDropped:  []string{root},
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

	root := "/"
	if isWindows {
		root = "C:\\"
	}

	// One folder more than fits into the repaired list, so that the repair also
	// has to cut the list down: otherwise the repaired list would be rejected
	// again and could never be stored.
	keptFolders := maxExcludePathsEntries - 1
	extraFolders := make([]string, 0, keptFolders+1)
	for pos := 0; pos < keptFolders+1; pos++ {
		folder := filepath.Join(dataDir, fmt.Sprintf("folder-%02d", pos))
		mustMkdirAll(t, folder)
		extraFolders = append(extraFolders, folder)
	}

	// Write a configuration with a rejected exclusion list and with values that
	// must survive the repair: one value that fails to load and one key that the
	// configuration does not know.
	configFile := filepath.Join(dataDir, "config.json")
	initialConfig, err := json.MarshalIndent(map[string]interface{}{
		"filter": map[string]interface{}{
			"excludePaths": append([]string{root, present}, extraFolders...),
		},
		"core": map[string]interface{}{"devMode": "not-a-bool"},
		"some": map[string]interface{}{"unknown": 1},
	}, "", "  ")
	if err != nil {
		t.Fatalf("failed to encode the test config: %v", err)
	}
	if err := os.WriteFile(configFile, initialConfig, 0o600); err != nil {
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

	// Repair the list: the filesystem root is dropped and the list is cut down
	// to the limit, everything else survives.
	repairExcludePathsOnStartup()

	wantSurviving := append([]string{present}, extraFolders[:keptFolders]...)

	active := config.Concurrent.GetAsStringArray(CfgOptionExcludePathsKey, nil)()
	if !sameStrings(active, wantSurviving) {
		t.Fatalf("active value = %#v, want %#v", active, wantSurviving)
	}
	stored, found := configFileExcludePaths(t, dataDir)
	if !found {
		t.Fatal("the option was removed from the config file")
	}
	if !sameStrings(stored, wantSurviving) {
		t.Fatalf("stored value = %#v, want %#v", stored, wantSurviving)
	}
	// The repaired list must load without errors on the next start.
	if err := validateExcludePaths(stored); err != nil {
		t.Fatalf("the repaired list is not valid: %v", err)
	}

	// Repairing the exclusion list must not touch anything else in the config
	// file: storing the repaired value with SaveConfig used to drop every value
	// that failed to load and every key this version does not know.
	storedValues := allStoredConfigValues(t, dataDir)
	if devMode, ok := storedValues["core/devMode"]; !ok || devMode != "not-a-bool" {
		t.Errorf("core/devMode = %#v, want the value that failed to load", storedValues["core/devMode"])
	}
	if _, ok := storedValues["some/unknown"]; !ok {
		t.Error("the unknown key some/unknown was removed by the repair")
	}

	// The stale notification of the invalid setting was removed again.
	if notifications.Get(excludePathsNotificationID) != nil {
		t.Error("the notification of the invalid setting was not removed")
	}

	// The module state about invalid settings stays: another option is still
	// invalid, so the user must still be asked to fix the configuration.
	if !hasModuleState(notificationsModule, configValidationStateID) {
		t.Errorf("the module state %q was removed although another option is still invalid", configValidationStateID)
	}

	// The surviving folders are still excluded.
	if !isExcludedProcessPath(filepath.Join(present, "app.exe")) {
		t.Error("the process of the surviving folder is not excluded anymore")
	}
	if !isExcludedProcessPath(filepath.Join(extraFolders[0], "app.exe")) {
		t.Error("the process of the extra folder is not excluded anymore")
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

	// When every entry of the rejected list is invalid, an empty list is stored,
	// so that the option does not disappear from the config file on the next
	// save.
	captureExcludePaths([]string{root})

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

	// Saving a folder that does not exist is still refused: the filesystem is
	// only skipped while the configuration is being loaded.
	if err := validateExcludePaths([]string{vanished}); err == nil {
		t.Error("saving a vanished folder must still fail")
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

// excludePathPrefixCacheBuildCount returns how often the prefix cache was
// rebuilt. The lock keeps the read race free.
func excludePathPrefixCacheBuildCount() int {
	excludePathPrefixCacheLock.Lock()
	defer excludePathPrefixCacheLock.Unlock()

	return excludePathPrefixCacheBuilds
}

// TestExcludePathPrefixCache verifies that the matching prefixes are only
// normalized again when the exclusion list changes, and that the cache serves
// the prefixes of the new list afterwards.
func TestExcludePathPrefixCache(t *testing.T) {
	t.Parallel()

	first := []string{"/opt/first"}
	second := []string{"/opt/second"}
	if isWindows {
		first = []string{"C:\\First"}
		second = []string{"C:\\Second"}
	}

	firstPrefixes := excludePathPrefixes(first)
	builds := excludePathPrefixCacheBuildCount()
	if len(firstPrefixes) != 1 {
		t.Fatalf("prefixes = %#v, want one prefix", firstPrefixes)
	}

	// The same list must be served from the cache.
	again := excludePathPrefixes(first)
	if builds != excludePathPrefixCacheBuildCount() {
		t.Error("the prefixes were rebuilt although the list did not change")
	}
	if !sameStrings(again, firstPrefixes) {
		t.Errorf("cached prefixes = %#v, want %#v", again, firstPrefixes)
	}

	// A changed list must rebuild the cache.
	secondPrefixes := excludePathPrefixes(second)
	if excludePathPrefixCacheBuildCount() != builds+1 {
		t.Error("the prefixes were not rebuilt after the list changed")
	}
	if len(secondPrefixes) != 1 || secondPrefixes[0] == firstPrefixes[0] {
		t.Errorf("prefixes = %#v, want the prefix of the new list", secondPrefixes)
	}
}

// TestValidateExcludePathsSkipsFilesystemOnLoad is the regression test for the
// service that needed far more than the 30 seconds the service manager allows
// to start: the exclusion list contained a folder on an unavailable share and
// validating it blocked. While the configuration is loaded, the existence of a
// folder must not be checked.
func TestValidateExcludePathsSkipsFilesystemOnLoad(t *testing.T) {
	if !isWindows {
		t.Skip("a dead network path is only reachable on Windows")
	}

	// TEST-NET-1 is reserved for documentation and routed into nowhere, so
	// accessing it waits for a timeout instead of answering.
	deadNetworkPath := "\\\\192.0.2.1\\share\\games"

	start := time.Now()
	var loadErr error
	if err := config.WithConfigLoading(func() error {
		loadErr = validateExcludePaths([]string{deadNetworkPath})
		return nil
	}); err != nil {
		t.Fatalf("WithConfigLoading returned an error: %v", err)
	}
	if elapsed := time.Since(start); elapsed > 100*time.Millisecond {
		t.Fatalf("validating the list took %s while the config was loading, the filesystem must not be touched", elapsed)
	}
	if loadErr != nil {
		t.Fatalf("a structurally valid network path was rejected while loading: %v", loadErr)
	}

	// Structural problems are still reported while loading.
	var rootErr error
	if err := config.WithConfigLoading(func() error {
		rootErr = validateExcludePaths([]string{"C:\\"})
		return nil
	}); err != nil {
		t.Fatalf("WithConfigLoading returned an error: %v", err)
	}
	if rootErr == nil {
		t.Error("a filesystem root must still be rejected while loading")
	}

	// Saving the list from the API or the user interface still checks that the
	// folder exists.
	missing := filepath.Join(t.TempDir(), "missing")
	if err := validateExcludePaths([]string{missing}); err == nil {
		t.Error("a folder that does not exist must be rejected when the list is saved")
	}
}

// TestStartupRepairDoesNotTouchFilesystem verifies that the startup repair is
// purely structural: a folder on an unavailable network share must not delay the
// service start, the entry simply stays in the list and never matches.
func TestStartupRepairDoesNotTouchFilesystem(t *testing.T) {
	if !isWindows {
		t.Skip("a dead network path is only reachable on Windows")
	}

	deadNetworkPath := "\\\\192.0.2.1\\share\\games"
	root := "C:\\"

	start := time.Now()
	kept, dropped := survivingExcludePaths([]string{root, deadNetworkPath})
	if elapsed := time.Since(start); elapsed > 100*time.Millisecond {
		t.Fatalf("repairing the list took %s, the filesystem must not be touched", elapsed)
	}

	if !sameStrings(kept, []string{deadNetworkPath}) {
		t.Errorf("kept = %#v, want the network path to survive", kept)
	}
	if !sameStrings(dropped, []string{root}) {
		t.Errorf("dropped = %#v, want the filesystem root", dropped)
	}
}
