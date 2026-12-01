package info

import "testing"

// VersionWithRevision — то, что видит канал обновлений. Без ldflags ревизии нет.
func TestVersionWithRevision(t *testing.T) {
	origRevision, origVersionNumber := revision, versionNumber
	defer func() { revision, versionNumber = origRevision, origVersionNumber }()

	versionNumber = "2.2.9"

	tests := []struct{ revision, want string }{
		{"", "2.2.9"},
		{"0", "2.2.9"},
		{"8", "2.2.9-r8"},
		{"r8", "2.2.9-r8"},
		{" 8 ", "2.2.9-r8"},
	}
	for _, tc := range tests {
		revision = tc.revision
		if got := VersionWithRevision(); got != tc.want {
			t.Errorf("revision %q: VersionWithRevision() = %q, want %q", tc.revision, got, tc.want)
		}
	}
}
