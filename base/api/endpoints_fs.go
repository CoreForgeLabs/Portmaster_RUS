package api

import (
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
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
	Error  string     `json:"error,omitempty"`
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

	if requested == "" {
		// Return the available volumes.
		for _, letter := range "ABCDEFGHIJKLMNOPQRSTUVWXYZ" {
			root := string(letter) + ":\\"
			if st, err := os.Stat(root); err == nil && st.IsDir() {
				listing.Dirs = append(listing.Dirs, DirEntry{
					Name: string(letter) + ":",
					Path: root,
				})
			}
		}
		writeDirListing(w, listing)
		return
	}

	clean := filepath.Clean(requested)
	if !filepath.IsAbs(clean) {
		listing.Error = "path is not absolute"
		writeDirListing(w, listing)
		return
	}

	st, err := os.Stat(clean)
	switch {
	case err != nil:
		listing.Error = "cannot access path: " + err.Error()
		writeDirListing(w, listing)
		return
	case !st.IsDir():
		listing.Error = "path is not a directory"
		writeDirListing(w, listing)
		return
	}

	entries, err := os.ReadDir(clean)
	if err != nil {
		listing.Error = "cannot read directory: " + err.Error()
		writeDirListing(w, listing)
		return
	}

	for _, entry := range entries {
		// Skip files, symlinks and junctions, but keep real directories.
		if !entry.IsDir() || entry.Type()&os.ModeSymlink != 0 {
			continue
		}
		name := entry.Name()
		if strings.TrimSpace(name) == "" {
			continue
		}

		listing.Dirs = append(listing.Dirs, DirEntry{
			Name: name,
			Path: filepath.Join(clean, name),
		})
		if len(listing.Dirs) >= maxDirListingEntries {
			listing.Truncated = true
			break
		}
	}

	sort.Slice(listing.Dirs, func(i, j int) bool {
		return strings.ToLower(listing.Dirs[i].Name) < strings.ToLower(listing.Dirs[j].Name)
	})

	listing.Path = clean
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
