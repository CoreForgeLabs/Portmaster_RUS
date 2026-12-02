package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"

	"github.com/safing/portmaster/base/config"
)

// callListDirectories calls the directory listing endpoint directly, which
// bypasses the admin permission check of the endpoint registration.
func callListDirectories(t *testing.T, path string) DirListing {
	t.Helper()

	target := "/api/v1/fs/dirs"
	if path != "" {
		target += "?path=" + url.QueryEscape(path)
	}

	recorder := httptest.NewRecorder()
	listDirectories(recorder, httptest.NewRequest(http.MethodGet, target, nil))

	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200 (body: %s)", recorder.Code, recorder.Body.String())
	}

	var listing DirListing
	if err := json.Unmarshal(recorder.Body.Bytes(), &listing); err != nil {
		t.Fatalf("failed to decode the listing %q: %v", recorder.Body.String(), err)
	}

	return listing
}

// mustMkdir creates the given directory and its parents.
func mustMkdir(t *testing.T, path string) {
	t.Helper()

	if err := os.MkdirAll(path, 0o755); err != nil {
		t.Fatalf("failed to create %s: %v", path, err)
	}
}

// dirNames returns the names of the given entries.
func dirNames(dirs []DirEntry) []string {
	names := make([]string, 0, len(dirs))
	for _, dir := range dirs {
		names = append(names, dir.Name)
	}
	return names
}

// TestListDirectoriesIsSorted verifies that the entries are sorted
// case-insensitively and that the response reports the requested path and its
// parent.
func TestListDirectoriesIsSorted(t *testing.T) {
	t.Parallel()

	directory := t.TempDir()
	for _, name := range []string{"cherry", "banana", "Apple"} {
		mustMkdir(t, filepath.Join(directory, name))
	}
	// Files are not part of the listing.
	if err := os.WriteFile(filepath.Join(directory, "notes.txt"), []byte("x"), 0o600); err != nil {
		t.Fatalf("failed to create the test file: %v", err)
	}

	listing := callListDirectories(t, directory)
	if listing.Error != "" {
		t.Fatalf("listing returned an error: %s", listing.Error)
	}
	if listing.Truncated {
		t.Error("the listing must not be truncated")
	}
	if listing.Path != directory {
		t.Errorf("path = %q, want %q", listing.Path, directory)
	}
	if listing.Parent != filepath.Dir(directory) {
		t.Errorf("parent = %q, want %q", listing.Parent, filepath.Dir(directory))
	}

	want := []string{"Apple", "banana", "cherry"}
	got := dirNames(listing.Dirs)
	if strings.Join(got, "|") != strings.Join(want, "|") {
		t.Errorf("names = %v, want %v", got, want)
	}
	for _, dir := range listing.Dirs {
		if dir.Path != filepath.Join(directory, dir.Name) {
			t.Errorf("path of %q = %q, want it inside the listing path", dir.Name, dir.Path)
		}
	}
}

// TestListDirectoriesSortsBeforeTruncating is the regression test for a listing
// that was cut off while it was read and only sorted afterwards: the entries
// that were kept were the ones the filesystem returned first, not the
// alphabetically first ones.
func TestListDirectoriesSortsBeforeTruncating(t *testing.T) {
	t.Parallel()

	directory := t.TempDir()
	for pos := 0; pos < maxDirListingEntries; pos++ {
		mustMkdir(t, filepath.Join(directory, fmt.Sprintf("x-%03d", pos)))
	}
	// Sorting case-insensitively puts "Y" behind all "x-" folders, while the
	// byte-wise order of the directory returns it first.
	mustMkdir(t, filepath.Join(directory, "Y"))

	listing := callListDirectories(t, directory)
	if listing.Error != "" {
		t.Fatalf("listing returned an error: %s", listing.Error)
	}
	if !listing.Truncated {
		t.Fatal("the listing must be reported as truncated")
	}
	if len(listing.Dirs) != maxDirListingEntries {
		t.Fatalf("%d entries were returned, want %d", len(listing.Dirs), maxDirListingEntries)
	}

	names := dirNames(listing.Dirs)
	if names[0] != "x-000" {
		t.Errorf("first entry = %q, want x-000", names[0])
	}
	if names[len(names)-1] != fmt.Sprintf("x-%03d", maxDirListingEntries-1) {
		t.Errorf("last entry = %q, want the last alphabetical entry", names[len(names)-1])
	}
	for _, name := range names {
		if name == "Y" {
			t.Error("Y must be cut off, it is the alphabetically last entry")
		}
	}
}

// TestListDirectoriesErrorsMentionPath verifies that every error of the
// endpoint contains the path that was asked for, so that the user interface can
// show which path failed.
func TestListDirectoriesErrorsMentionPath(t *testing.T) {
	t.Parallel()

	directory := t.TempDir()

	missing := filepath.Join(directory, "missing")
	listing := callListDirectories(t, missing)
	if listing.Error == "" {
		t.Fatal("listing a missing directory must return an error")
	}
	if !strings.Contains(listing.Error, missing) {
		t.Errorf("error = %q, want it to contain the path %q", listing.Error, missing)
	}
	if listing.Path != missing {
		t.Errorf("path = %q, want %q", listing.Path, missing)
	}
	if len(listing.Dirs) != 0 {
		t.Errorf("dirs = %v, want an empty list", dirNames(listing.Dirs))
	}

	file := filepath.Join(directory, "notes.txt")
	if err := os.WriteFile(file, []byte("x"), 0o600); err != nil {
		t.Fatalf("failed to create the test file: %v", err)
	}
	listing = callListDirectories(t, file)
	if !strings.Contains(listing.Error, "not a directory") {
		t.Errorf("error = %q, want a message about a file", listing.Error)
	}
	if !strings.Contains(listing.Error, file) {
		t.Errorf("error = %q, want it to contain the path %q", listing.Error, file)
	}

	listing = callListDirectories(t, "relative/folder")
	if !strings.Contains(listing.Error, "not absolute") {
		t.Errorf("error = %q, want a message about a relative path", listing.Error)
	}
	if !strings.Contains(listing.Error, "relative/folder") {
		t.Errorf("error = %q, want it to contain the requested path", listing.Error)
	}
}

// TestListDirectoriesErrorCodes verifies that every error of the endpoint sends
// the stable code of its error class, so that the user interface can translate
// the message instead of showing the English text of the core.
func TestListDirectoriesErrorCodes(t *testing.T) {
	t.Parallel()

	directory := t.TempDir()

	file := filepath.Join(directory, "notes.txt")
	if err := os.WriteFile(file, []byte("x"), 0o600); err != nil {
		t.Fatalf("failed to create the test file: %v", err)
	}

	for _, test := range []struct {
		name    string
		path    string
		code    config.ValidationErrorCode
		wantErr string
	}{
		{
			name:    "missing folder",
			path:    filepath.Join(directory, "missing"),
			code:    config.CodeNotExists,
			wantErr: "cannot access path",
		},
		{
			name:    "file instead of a folder",
			path:    file,
			code:    config.CodeNotDir,
			wantErr: "not a directory",
		},
		{
			name:    "relative path",
			path:    "relative/folder",
			code:    config.CodeNotAbsolute,
			wantErr: "not absolute",
		},
	} {
		test := test
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()

			listing := callListDirectories(t, test.path)
			if listing.Code != test.code {
				t.Errorf("code = %q, want %q", listing.Code, test.code)
			}
			if got := listing.Params[config.ParamPath]; got == "" {
				t.Errorf("params = %v, want the requested path", listing.Params)
			}
			// The plain message is kept for older clients, only the code is new.
			if !strings.Contains(listing.Error, test.wantErr) {
				t.Errorf("error = %q, want it to contain %q", listing.Error, test.wantErr)
			}
		})
	}
}

// TestListDirectoriesWithoutErrorHasNoCode verifies that a successful listing
// does not send a code or parameters, so that the user interface does not try
// to translate anything.
func TestListDirectoriesWithoutErrorHasNoCode(t *testing.T) {
	t.Parallel()

	directory := t.TempDir()
	mustMkdir(t, filepath.Join(directory, "folder"))

	listing := callListDirectories(t, directory)
	if listing.Code != "" {
		t.Errorf("code = %q, want no code", listing.Code)
	}
	if len(listing.Params) != 0 {
		t.Errorf("params = %v, want no parameters", listing.Params)
	}
	if listing.Error != "" {
		t.Errorf("error = %q, want no error", listing.Error)
	}
}

// TestListVolumeDirs verifies that the volumes are listed without stat-ing every
// drive letter and that every entry is a usable path.
func TestListVolumeDirs(t *testing.T) {
	t.Parallel()

	if listing := callListDirectories(t, ""); listing.Error != "" {
		t.Fatalf("listing the volumes returned an error: %s", listing.Error)
	}

	dirs := listVolumeDirs()
	if len(dirs) == 0 {
		t.Fatal("no volumes were found")
	}

	for _, dir := range dirs {
		if dir.Name == "" {
			t.Errorf("volume %q has no name", dir.Path)
		}
		if !filepath.IsAbs(dir.Path) {
			t.Errorf("volume path %q is not absolute", dir.Path)
		}
	}

	if runtime.GOOS != "windows" {
		if len(dirs) != 1 || dirs[0].Path != string(filepath.Separator) {
			t.Fatalf("volumes = %#v, want the filesystem root", dirs)
		}
		return
	}

	// The drive the test runs on must be listed.
	wantVolume := strings.TrimSuffix(filepath.VolumeName(os.TempDir()), string(filepath.Separator))
	found := false
	for _, dir := range dirs {
		if strings.EqualFold(dir.Name, wantVolume) {
			found = true
		}
		if !strings.HasSuffix(dir.Path, ":\\") {
			t.Errorf("volume path %q must end with a drive root", dir.Path)
		}
		if dir.Name+string(filepath.Separator) != dir.Path {
			t.Errorf("volume %q has the unexpected path %q", dir.Name, dir.Path)
		}
	}
	if !found {
		t.Errorf("the volume %q of the test is not listed: %#v", wantVolume, dirs)
	}
}
