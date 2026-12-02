package community

import (
	"errors"
	"fmt"
	"regexp"
	"strconv"
	"strings"

	semver "github.com/hashicorp/go-version"
)

var (
	// ErrInvalidVersion is returned when a version or release tag cannot be parsed.
	ErrInvalidVersion = errors.New("invalid version")

	// ErrNotCommunityChannel is returned when an operation is requested while the
	// configured update channel is not the community channel.
	ErrNotCommunityChannel = errors.New("update channel is not \"community\"")

	// ErrConfirmationRequired is returned when an installation is requested
	// without an explicit confirmation.
	ErrConfirmationRequired = errors.New("installation requires explicit confirmation")

	// ErrNothingToInstall is returned when the available release is not newer
	// than the currently installed version.
	ErrNothingToInstall = errors.New("no newer community release available")

	// ErrInvalidManifest is returned when a release manifest is missing data or
	// is not consistent with the release it belongs to.
	ErrInvalidManifest = errors.New("invalid release manifest")

	// ErrInvalidDownloadURL is returned when a download URL points to a host or
	// scheme that is not allowed.
	ErrInvalidDownloadURL = errors.New("download URL is not allowed")

	// ErrInstallInProgress is returned when an installation is requested while
	// another one is still running in this process.
	ErrInstallInProgress = errors.New("another community update installation is already running")

	// ErrStaleRelease is returned when the latest release could not be confirmed
	// right now (GitHub rate limit, no network) and only the last known release
	// is available. Installing that could install a version other than the one
	// the user saw.
	ErrStaleRelease = errors.New("the latest community release could not be confirmed")
)

// versionPattern matches the release tags of the Portmaster RUS repository:
// v2.2.9, 2.2.9, v2.2.9-r3 or v2.2.9.1-r12. Anything else is rejected, so that
// a release with a foreign tag can never be treated as an update.
var versionPattern = regexp.MustCompile(`^v?(\d+(?:\.\d+){2,3})(?:-r(\d+))?$`)

// Version is a Portmaster version with the RUS revision ("rN") suffix.
//
// The upstream version format is plain semver; the RUS fork appends a revision
// to the tag ("v2.2.9-r3"). The revision is not part of semver and would sort
// below the plain version as a pre-release, hence it is split off and compared
// separately.
type Version struct {
	// Tag is the original tag or version string.
	Tag string
	// Number is the semver part of the version.
	Number *semver.Version
	// Revision is the RUS revision ("r3" -> 3). Zero if there is none.
	Revision int
}

// ParseVersion parses a Portmaster RUS version or release tag.
func ParseVersion(version string) (Version, error) {
	trimmed := strings.TrimSpace(version)

	matches := versionPattern.FindStringSubmatch(trimmed)
	if matches == nil {
		return Version{}, fmt.Errorf("%w: %q", ErrInvalidVersion, version)
	}

	number, err := semver.NewVersion(matches[1])
	if err != nil {
		return Version{}, fmt.Errorf("%w: %q: %s", ErrInvalidVersion, version, err)
	}

	revision := 0
	if matches[2] != "" {
		revision, err = strconv.Atoi(matches[2])
		if err != nil {
			return Version{}, fmt.Errorf("%w: %q: %s", ErrInvalidVersion, version, err)
		}
	}

	return Version{
		Tag:      trimmed,
		Number:   number,
		Revision: revision,
	}, nil
}

// String returns the normalized version string, including the revision.
func (v Version) String() string {
	if v.Number == nil {
		return v.Tag
	}
	if v.Revision > 0 {
		return fmt.Sprintf("%s-r%d", v.Number.String(), v.Revision)
	}
	return v.Number.String()
}

// Compare returns -1, 0 or 1 if v is older, equal or newer than other.
func (v Version) Compare(other Version) int {
	if v.Number != nil && other.Number != nil {
		if cmp := v.Number.Compare(other.Number); cmp != 0 {
			return cmp
		}
	}
	switch {
	case v.Revision < other.Revision:
		return -1
	case v.Revision > other.Revision:
		return 1
	default:
		return 0
	}
}

// IsNewerThan returns whether v is newer than other.
func (v Version) IsNewerThan(other Version) bool {
	return v.Compare(other) > 0
}
