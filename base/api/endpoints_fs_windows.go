//go:build windows

package api

import (
	"golang.org/x/sys/windows"
)

// listVolumeDirs returns the volumes that are currently available. The bitmask
// of the logical drives answers this with a single call, so that a disconnected
// network drive cannot block the request and the 26 former stat calls are gone.
func listVolumeDirs() []DirEntry {
	mask, err := windows.GetLogicalDrives()
	if err != nil {
		return []DirEntry{}
	}

	dirs := make([]DirEntry, 0, 26)
	for pos := 0; pos < 26; pos++ {
		if mask&(1<<uint(pos)) == 0 {
			continue
		}
		letter := string(rune('A' + pos))
		dirs = append(dirs, DirEntry{
			Name: letter + ":",
			Path: letter + ":\\",
		})
	}

	return dirs
}
