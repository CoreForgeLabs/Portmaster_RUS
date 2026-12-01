package community

import (
	"path/filepath"
	"strings"
)

const (
	// TargetPortmasterZip is the localized UI bundle.
	TargetPortmasterZip = "portmaster.zip"
	// TargetPortmasterCore is the core service binary.
	TargetPortmasterCore = "portmaster-core.exe"
)

// AllowedTargets is the hard whitelist of files that the community update
// channel may ever write to the binary directory.
//
// Everything else in C:\Program Files\Portmaster - most notably
// portmaster.exe, assets.zip, portmaster-kext.sys and uninstall.exe - is never
// touched: not deleted, not renamed and not overwritten.
var AllowedTargets = []string{
	TargetPortmasterZip,
	TargetPortmasterCore,
}

// CanonicalTarget returns the whitelisted file name for the given name.
//
// The check is strict on purpose: path separators, traversal, directories and
// every file that is not on the whitelist are rejected. Matching is case
// insensitive, as the target filesystem (NTFS) is case insensitive, and the
// canonical spelling is returned.
func CanonicalTarget(name string) (string, bool) {
	trimmed := strings.TrimSpace(name)
	if trimmed == "" {
		return "", false
	}
	// Reject paths and traversal outright.
	if strings.ContainsAny(trimmed, "/\\:") {
		return "", false
	}
	if trimmed != filepath.Base(trimmed) || trimmed == "." || trimmed == ".." {
		return "", false
	}

	for _, target := range AllowedTargets {
		if strings.EqualFold(trimmed, target) {
			return target, true
		}
	}

	return "", false
}

// IsAllowedTarget reports whether name is part of the hard whitelist.
func IsAllowedTarget(name string) bool {
	_, ok := CanonicalTarget(name)
	return ok
}
