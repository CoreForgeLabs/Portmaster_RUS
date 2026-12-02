package core

import (
	"errors"
	"net/http"
	"strings"
	"testing"

	"github.com/safing/portmaster/base/api"
	"github.com/safing/portmaster/base/config"
	"github.com/safing/portmaster/service/updates/community"
)

// TestUpdateChannelOptionRegistered verifies that the RUS only option is
// registered with the expected default and values, so that the UI can render
// it and existing configs automatically switch to the community channel.
func TestUpdateChannelOptionRegistered(t *testing.T) {
	if err := registerUpdateConfig(); err != nil {
		t.Fatalf("failed to register the update config: %s", err)
	}

	option, err := config.GetOption(UpdateChannelKey)
	if err != nil {
		t.Fatalf("the option %q is not registered: %s", UpdateChannelKey, err)
	}

	if option.DefaultValue != community.ChannelCommunity {
		t.Errorf("default value = %v, want %q", option.DefaultValue, community.ChannelCommunity)
	}
	if option.OptType != config.OptTypeString {
		t.Errorf("option type = %v, want OptTypeString", option.OptType)
	}
	if option.RequiresRestart {
		t.Error("the option requires a restart, but it is applied at runtime")
	}
	if category, ok := option.Annotations[config.CategoryAnnotation].(string); !ok || category != "Updates" {
		t.Errorf("category annotation = %v, want %q", option.Annotations[config.CategoryAnnotation], "Updates")
	}

	values := make(map[string]bool, len(option.PossibleValues))
	for _, possible := range option.PossibleValues {
		if value, ok := possible.Value.(string); ok {
			values[value] = true
		}
	}
	for _, want := range []string{
		community.ChannelCommunity,
		community.ChannelOfficial,
		community.ChannelOff,
	} {
		if !values[want] {
			t.Errorf("possible value %q is missing", want)
		}
	}

	// The channel constants of the core have to match the community package,
	// because the HTTP API passes the configured value through.
	if UpdateChannelCommunity != community.ChannelCommunity ||
		UpdateChannelOfficial != community.ChannelOfficial ||
		UpdateChannelOff != community.ChannelOff {
		t.Error("the update channel constants of the core do not match the community package")
	}
}

// TestCommunityUpdateEndpointsRegistered verifies that the three endpoints of
// the community channel are registered below /api/v1/ with user permission,
// so that the GUI can reach them and nobody else can.
func TestCommunityUpdateEndpointsRegistered(t *testing.T) {
	err := registerCommunityUpdateEndpoints()
	if err != nil && !errors.Is(err, api.ErrAlreadyRegistered) {
		t.Fatalf("failed to register the community endpoints: %s", err)
	}

	for _, tc := range []struct {
		path       string
		method     string
		readAccess bool
	}{
		{path: "updates/community", method: http.MethodGet, readAccess: true},
		{path: "updates/community/check", method: http.MethodPost},
		{path: "updates/community/install", method: http.MethodPost},
	} {
		endpoint, err := api.GetEndpointByPath(tc.path)
		if err != nil {
			t.Errorf("endpoint %q is not registered: %s", tc.path, err)
			continue
		}

		if tc.readAccess {
			if endpoint.Read != api.PermitUser {
				t.Errorf("endpoint %q read permission = %s, want %s", tc.path, endpoint.Read, api.PermitUser)
			}
			if endpoint.ReadMethod != tc.method {
				t.Errorf("endpoint %q read method = %q, want %q", tc.path, endpoint.ReadMethod, tc.method)
			}
			continue
		}

		if endpoint.Write != api.PermitUser {
			t.Errorf("endpoint %q write permission = %s, want %s", tc.path, endpoint.Write, api.PermitUser)
		}
		if endpoint.WriteMethod != tc.method {
			t.Errorf("endpoint %q write method = %q, want %q", tc.path, endpoint.WriteMethod, tc.method)
		}
	}
}

// TestCommunityUpdateStatusRejectsForeignChannel verifies that the read endpoint
// answers with the documented client error instead of an internal server error
// when the community channel is not active, and that it never reaches the
// network in that case.
func TestCommunityUpdateStatusRejectsForeignChannel(t *testing.T) {
	for _, channel := range []string{UpdateChannelOfficial, UpdateChannelOff, "", "community "} {
		previous := updateChannel
		updateChannel = func() string { return channel }
		t.Cleanup(func() { updateChannel = previous })

		status, err := communityUpdateStatus(nil)
		if err == nil {
			t.Fatalf("channel %q: status %+v returned without an error", channel, status)
		}
		if !errors.Is(err, community.ErrNotCommunityChannel) {
			t.Errorf("channel %q: error = %v, want ErrNotCommunityChannel", channel, err)
		}

		var statusErr *api.HTTPStatusError
		if !errors.As(err, &statusErr) {
			t.Fatalf("channel %q: no HTTP status attached to the error", channel)
		}
		if got := statusErr.HTTPStatus(); got != http.StatusBadRequest {
			t.Errorf("channel %q: HTTP status = %d, want %d", channel, got, http.StatusBadRequest)
		}

		updateChannel = previous
	}
}

// TestCommunityAPIErrorMapping verifies that the errors of the community
// channel reach the API caller with a useful status code. In particular, a
// request on the official or "off" channel has to fail instead of silently
// doing nothing.
func TestCommunityAPIErrorMapping(t *testing.T) {
	for _, tc := range []struct {
		name string
		err  error
		want int
	}{
		{name: "wrong channel", err: community.ErrNotCommunityChannel, want: http.StatusBadRequest},
		{name: "no confirmation", err: community.ErrConfirmationRequired, want: http.StatusBadRequest},
		{name: "broken manifest", err: community.ErrInvalidManifest, want: http.StatusBadRequest},
		{name: "forbidden URL", err: community.ErrInvalidDownloadURL, want: http.StatusBadRequest},
		{name: "nothing to install", err: community.ErrNothingToInstall, want: http.StatusConflict},
		{name: "installation in progress", err: community.ErrInstallInProgress, want: http.StatusConflict},
		{name: "stale release", err: community.ErrStaleRelease, want: http.StatusServiceUnavailable},
	} {
		wrapped := communityAPIError(tc.err)
		if !errors.Is(wrapped, tc.err) {
			t.Errorf("%s: the error is not preserved, errors.Is fails", tc.name)
		}

		var statusErr *api.HTTPStatusError
		if !errors.As(wrapped, &statusErr) {
			t.Errorf("%s: no HTTP status attached to the error", tc.name)
			continue
		}
		if got := statusErr.HTTPStatus(); got != tc.want {
			t.Errorf("%s: HTTP status = %d, want %d", tc.name, got, tc.want)
		}
	}

	// Unknown errors are passed through unchanged, so that the API handler
	// reports them as internal errors.
	other := errors.New("boom")
	if got := communityAPIError(other); got != other {
		t.Errorf("unknown errors are wrapped: %v", got)
	}
}

// TestStaleCheckMessageUsesTheTypedReason verifies that the reason of a stale
// check comes from the status field, not from a substring of the error text:
// otherwise rewording the message would silently turn the hint into "check
// failed".
func TestStaleCheckMessageUsesTheTypedReason(t *testing.T) {
	status := &community.Status{
		Channel:          community.ChannelCommunity,
		CurrentVersion:   "2.2.9-r3",
		AvailableVersion: "2.2.9-r4",
		Tag:              "v2.2.9-r4",
		IsNewer:          true,
		Stale:            true,
		StaleRateLimited: true,
		// Deliberately does not contain the words "rate limit".
		LastError: "GitHub answered 403 (quota exhausted for this address)",
	}

	message := staleCheckMessage(status)
	if !strings.Contains(message, "github rate limit") {
		t.Errorf("message = %q, want the github rate limit hint", message)
	}
	if !strings.Contains(message, status.Tag) {
		t.Errorf("message = %q, want the shown release %q", message, status.Tag)
	}
	if !strings.Contains(message, status.LastError) {
		t.Errorf("message = %q, want the reason %q", message, status.LastError)
	}

	// Without the flag the check is reported as a plain failed check.
	status.StaleRateLimited = false
	if message := staleCheckMessage(status); strings.Contains(message, "github rate limit") {
		t.Errorf("message = %q, wants no rate limit hint without the flag", message)
	}
}
