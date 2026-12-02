package api

import (
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"github.com/safing/portmaster/base/config"
)

// maxDirListingEntries limits the number of directories returned per request,
// so that huge directories (like C:\Windows\WinSxS) cannot stall the UI.
const maxDirListingEntries = 500

// DirEntry is a single directory in a directory listing.
type DirEntry struct {
	Name string `json:"name"`
	Path string `json:"path"`
}

// DirListing is the response of the directory listing endpoint.
type DirListing struct {
	Path   string     `json:"path,omitempty"`
	Parent string     `json:"parent,omitempty"`
	Dirs   []DirEntry `json:"dirs"`
	// Truncated is true when the directory has more entries than are returned.
	Truncated bool `json:"truncated,omitempty"`

	// Error is the human readable reason of a failed listing. It is kept for
	// older clients, which only know this field.
	Error string `json:"error,omitempty"`

	// Code is the stable, machine readable code of the error class. The user
	// interface translates it and only falls back to Error for unknown codes,
	// so that the English text of the core is never shown to the user.
	Code config.ValidationErrorCode `json:"code,omitempty"`

	// Params are the parameters of the code, currently the requested path.
	Params map[string]string `json:"params,omitempty"`
}

// setError marks the listing as failed, with a human readable message and the
// stable code of the error class.
func (listing *DirListing) setError(code config.ValidationErrorCode, message, path string) {
	listing.Error = message
	listing.Code = code
	listing.Params = map[string]string{config.ParamPath: path}
}

func registerFSEndpoints() error {
	return RegisterEndpoint(Endpoint{
		Path:        "fs/dirs",
		Read:        PermitAdmin,
		MimeType:    MimeTypeJSON,
		HandlerFunc: listDirectories,
		Name:        "List Directories",
		Description: "Returns the subdirectories of the given path. Used by the folder picker of the privacy filter.",
	})
}

// listDirectories returns the subdirectories of the directory given in the
// "path" query parameter. An empty path returns the available volumes.
func listDirectories(w http.ResponseWriter, r *http.Request) {
	listing := DirListing{Dirs: []DirEntry{}}
	requested := strings.TrimSpace(r.URL.Query().Get("path"))

	// Without a path, return the available volumes.
	if requested == "" {
		listing.Dirs = listVolumeDirs()
		writeDirListing(w, listing)
		return
	}

	clean := filepath.Clean(requested)

	// Always report which path was asked for, so that the user interface can
	// show a useful message for every error below.
	listing.Path = clean

	if !filepath.IsAbs(clean) {
		listing.setError(config.CodeNotAbsolute, "path is not absolute: "+requested, requested)
		writeDirListing(w, listing)
		return
	}

	// Check the path once, so that a missing path and a file get different error
	// messages. The listing itself needs only one directory read below, checking
	// every entry again would double the number of disk accesses.
	st, err := os.Stat(clean)
	switch {
	case os.IsNotExist(err):
		listing.setError(config.CodeNotExists, "cannot access path "+clean+": "+err.Error(), clean)
		writeDirListing(w, listing)
		return
	case err != nil:
		listing.setError(config.CodeCannotAccess, "cannot access path "+clean+": "+err.Error(), clean)
		writeDirListing(w, listing)
		return
	case !st.IsDir():
		listing.setError(config.CodeNotDir, "path is not a directory: "+clean, clean)
		writeDirListing(w, listing)
		return
	}

	entries, err := os.ReadDir(clean)
	if err != nil {
		listing.setError(config.CodeCannotAccess, "cannot read directory "+clean+": "+err.Error(), clean)
		writeDirListing(w, listing)
		return
	}

	// Collect every subdirectory first and sort the whole list, so that the
	// truncation below keeps the alphabetically first entries instead of the
	// first ones the filesystem happened to return.
	dirs := make([]DirEntry, 0, len(entries))
	for _, entry := range entries {
		// Skip files, symlinks and junctions, but keep real directories.
		if !entry.IsDir() || entry.Type()&os.ModeSymlink != 0 {
			continue
		}
		name := entry.Name()
		if strings.TrimSpace(name) == "" {
			continue
		}

		dirs = append(dirs, DirEntry{
			Name: name,
			Path: filepath.Join(clean, name),
		})
	}

	sort.Slice(dirs, func(i, j int) bool {
		left, right := strings.ToLower(dirs[i].Name), strings.ToLower(dirs[j].Name)
		if left == right {
			// Keep the result deterministic for names that differ in case only.
			return dirs[i].Name < dirs[j].Name
		}
		return left < right
	})

	if len(dirs) > maxDirListingEntries {
		dirs = dirs[:maxDirListingEntries]
		listing.Truncated = true
	}
	listing.Dirs = dirs

	if parent := filepath.Dir(clean); parent != clean {
		listing.Parent = parent
	}
	writeDirListing(w, listing)
}

func writeDirListing(w http.ResponseWriter, listing DirListing) {
	w.Header().Set("Content-Type", string(MimeTypeJSON))
	if err := json.NewEncoder(w).Encode(listing); err != nil {
		http.Error(w, "failed to encode directory listing: "+err.Error(), http.StatusInternalServerError)
	}
}
