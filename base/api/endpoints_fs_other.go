//go:build !windows

package api

// listVolumeDirs returns the only volume of a non-Windows system: the root of
// the filesystem.
func listVolumeDirs() []DirEntry {
	return []DirEntry{
		{Name: "/", Path: "/"},
	}
}
