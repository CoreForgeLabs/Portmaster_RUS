package core

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/safing/portmaster/base/api"
	"github.com/safing/portmaster/base/log"
	"github.com/safing/portmaster/service/updates/community"
)

// communityInstallRequest is the body of POST updates/community/install.
type communityInstallRequest struct {
	// Confirm has to be true; this is what makes an accidental installation
	// impossible.
	Confirm bool `json:"confirm"`
	// Tag optionally pins the installation to a specific release tag.
	Tag string `json:"tag,omitempty"`
}

// registerCommunityUpdateEndpoints registers the API of the community update
// channel. All endpoints fail if the update channel is not "community".
func registerCommunityUpdateEndpoints() error {
	if err := api.RegisterEndpoint(api.Endpoint{
		Path:        "updates/community",
		Read:        api.PermitUser,
		ReadMethod:  http.MethodGet,
		StructFunc:  communityUpdateStatus,
		Name:        "Get Community Update State",
		Description: "Returns the state of the community update channel: the configured channel, the currently installed version, the latest available version, the release link and notes.",
		Parameters: []api.Parameter{{
			Method:      http.MethodGet,
			Field:       "-",
			Description: "No parameters. Returns the last known state without performing a network request.",
		}},
	}); err != nil {
		return err
	}

	if err := api.RegisterEndpoint(api.Endpoint{
		Path:        "updates/community/check",
		Write:       api.PermitUser,
		WriteMethod: http.MethodPost,
		ActionFunc:  triggerCommunityUpdateCheck,
		Name:        "Check for Community Updates",
		Description: "Queries the latest release of the Portmaster RUS repository and returns whether it is newer than the installed version.",
	}); err != nil {
		return err
	}

	if err := api.RegisterEndpoint(api.Endpoint{
		Path:        "updates/community/install",
		Write:       api.PermitUser,
		WriteMethod: http.MethodPost,
		ActionFunc:  installCommunityUpdate,
		Name:        "Install Community Update",
		Description: "Downloads and installs the latest community release. Only portmaster.zip and portmaster-core.exe are replaced; every other file is left untouched. Requires an explicit confirmation in the request body and restarts the core service.",
		Parameters: []api.Parameter{
			{
				Method:      http.MethodPost,
				Field:       "confirm",
				Value:       "true",
				Description: "Required. Must be true, otherwise the installation is refused.",
			},
			{
				Method:      http.MethodPost,
				Field:       "tag",
				Value:       "v2.2.9-r3",
				Description: "Optional. Only install this exact release tag.",
			},
		},
	}); err != nil {
		return err
	}

	return nil
}

// communityUpdateStatus returns the last known state of the channel.
func communityUpdateStatus(_ *api.Request) (interface{}, error) {
	status, err := community.CurrentStatus(updateChannel())
	if err != nil {
		// Same mapping as the other two endpoints: a foreign channel is a client
		// error ("400"), not an internal one.
		return nil, communityAPIError(err)
	}

	return status, nil
}

// triggerCommunityUpdateCheck performs a forced update check.
func triggerCommunityUpdateCheck(ar *api.Request) (msg string, err error) {
	status, err := community.Check(ar.Context(), updateChannel())
	if err != nil {
		return "", communityAPIError(err)
	}

	// A stale answer is not a failure: the last known release is shown and the
	// message says why it could not be confirmed right now.
	if status.Stale {
		return staleCheckMessage(status), nil
	}

	if status.IsNewer {
		return fmt.Sprintf(
			"newer community release available: %s (installed: %s)",
			status.AvailableVersion, status.CurrentVersion,
		), nil
	}

	return fmt.Sprintf(
		"no newer community release (installed: %s, latest: %s)",
		status.CurrentVersion, status.AvailableVersion,
	), nil
}

// installCommunityUpdate installs the latest community release.
func installCommunityUpdate(ar *api.Request) (msg string, err error) {
	request := communityInstallRequest{}
	if len(ar.InputData) > 0 {
		if err := json.Unmarshal(ar.InputData, &request); err != nil {
			return "", api.ErrorWithStatus(
				fmt.Errorf("invalid request body: %w", err), http.StatusBadRequest,
			)
		}
	}
	// Allow the confirmation as a query parameter as well, so that a plain
	// "curl -X POST ...?confirm=true" works without a body.
	if !request.Confirm && ar.Request != nil {
		switch ar.Request.URL.Query().Get("confirm") {
		case "true", "yes", "1":
			request.Confirm = true
		}
	}
	if !request.Confirm {
		return "", api.ErrorWithStatus(community.ErrConfirmationRequired, http.StatusBadRequest)
	}

	result, err := community.Install(ar.Context(), updateChannel(), community.InstallOptions{
		Confirm: true,
		Tag:     request.Tag,
	})
	if err != nil {
		return "", communityAPIError(err)
	}

	log.Infof(
		"core: installed community update %s, restarting the core service",
		result.Version,
	)

	// Restart after the response has been sent, so that the caller still gets
	// the result. This is the same restart the official updater triggers: exit
	// code 23 and RestartService() in cmds/cmdbase.
	time.AfterFunc(2*time.Second, module.instance.Restart)

	return fmt.Sprintf(
		"community update %s installed, restarting the core service (backup: %s)",
		result.Version, result.BackupDir,
	), nil
}

// staleCheckMessage describes a check that could only report the last known
// release, so that the UI does not show it as a failed check.
func staleCheckMessage(status *community.Status) string {
	checked := "unknown"
	if !status.CheckedAt.IsZero() {
		checked = status.CheckedAt.UTC().Format(time.RFC3339)
	}

	// The reason is a field of the status, not a substring of the message: the
	// wording of LastError may change without changing what this means.
	reason := "check failed"
	if status.StaleRateLimited {
		reason = "github rate limit"
	}

	msg := fmt.Sprintf(
		"%s, showing the last known release %s (checked %s)",
		reason, status.Tag, checked,
	)
	if status.IsNewer {
		msg += fmt.Sprintf(
			"; a newer release is available: %s (installed: %s)",
			status.AvailableVersion, status.CurrentVersion,
		)
	}
	if status.LastError != "" {
		msg += ": " + status.LastError
	}

	return msg
}

// communityAPIError maps community errors to useful HTTP status codes.
func communityAPIError(err error) error {
	switch {
	case errors.Is(err, community.ErrNotCommunityChannel),
		errors.Is(err, community.ErrConfirmationRequired),
		errors.Is(err, community.ErrInvalidManifest),
		errors.Is(err, community.ErrInvalidDownloadURL):
		return api.ErrorWithStatus(err, http.StatusBadRequest)
	case errors.Is(err, community.ErrNothingToInstall):
		return api.ErrorWithStatus(err, http.StatusConflict)
	case errors.Is(err, community.ErrInstallInProgress):
		// Another installation is running - in this process or in another
		// portmaster-core (the installation lock is an OS file lock in the data
		// directory). The caller has to wait for it instead of racing with it.
		return api.ErrorWithStatus(err, http.StatusConflict)
	case errors.Is(err, community.ErrStaleRelease):
		// The release could not be confirmed (GitHub rate limit, no network) and
		// installing the last known release could install a version other than
		// the one the UI showed. Retrying later can work, so this is 503.
		return api.ErrorWithStatus(err, http.StatusServiceUnavailable)
	case errors.Is(err, community.ErrRateLimited):
		// The GitHub quota of this address is exhausted and nothing is cached to
		// show instead. Retrying later can work, so this is 503, not 500.
		return api.ErrorWithStatus(err, http.StatusServiceUnavailable)
	default:
		return err
	}
}
