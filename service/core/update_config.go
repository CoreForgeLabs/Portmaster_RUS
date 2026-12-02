package core

import (
	"path/filepath"

	"github.com/safing/portmaster/base/config"
	"github.com/safing/portmaster/base/info"
	"github.com/safing/portmaster/base/log"
	"github.com/safing/portmaster/service/configure"
	"github.com/safing/portmaster/service/mgr"
	"github.com/safing/portmaster/service/updates/community"
)

// Release Channel Configuration Keys.
const (
	ReleaseChannelKey     = "core/releaseChannel"
	ReleaseChannelJSONKey = "core.releaseChannel"
)

// Release Channels.
const (
	ReleaseChannelStable  = "stable"
	ReleaseChannelBeta    = "beta"
	ReleaseChannelStaging = "staging"
	ReleaseChannelSupport = "support"
)

const (
	enableSoftwareUpdatesKey = "core/automaticUpdates"
	enableIntelUpdatesKey    = "core/automaticIntelUpdates"
)

// Update Channel Configuration Keys.
const (
	UpdateChannelKey     = "core/updateChannel"
	UpdateChannelJSONKey = "core.updateChannel"
)

// Update Channels.
//
// This is an addition of the RUS fork: the official updater would replace the
// localized binaries with upstream builds, so it is disabled by default and
// our own channel of CoreForgeLabs/Portmaster_RUS releases is used instead.
const (
	// UpdateChannelCommunity uses our own releases (default).
	UpdateChannelCommunity = community.ChannelCommunity
	// UpdateChannelOfficial hands updates back to the official Safing updater.
	UpdateChannelOfficial = community.ChannelOfficial
	// UpdateChannelOff disables software update checks entirely.
	UpdateChannelOff = community.ChannelOff
)

var (
	releaseChannel        config.StringOption
	updateChannel         config.StringOption
	enableSoftwareUpdates config.BoolOption
	enableIntelUpdates    config.BoolOption

	initialReleaseChannel string
)

func registerUpdateConfig() error {
	err := config.Register(&config.Option{
		Name:            "Release Channel",
		Key:             ReleaseChannelKey,
		Description:     `Use "Stable" for the best experience. The "Beta" channel will have the newest features and fixes, but may also break and cause interruption. Use others only temporarily and when instructed.`,
		OptType:         config.OptTypeString,
		ExpertiseLevel:  config.ExpertiseLevelExpert,
		ReleaseLevel:    config.ReleaseLevelStable,
		RequiresRestart: true,
		DefaultValue:    ReleaseChannelStable,
		PossibleValues: []config.PossibleValue{
			{
				Name:        "Stable",
				Description: "Production releases.",
				Value:       ReleaseChannelStable,
			},
			{
				Name:        "Beta",
				Description: "Production releases for testing new features that may break and cause interruption.",
				Value:       ReleaseChannelBeta,
			},
			{
				Name:        "Support",
				Description: "Support releases or version changes for troubleshooting. Only use temporarily and when instructed.",
				Value:       ReleaseChannelSupport,
			},
			{
				Name:        "Staging",
				Description: "Dangerous development releases for testing random things and experimenting. Only use temporarily and when instructed.",
				Value:       ReleaseChannelStaging,
			},
		},
		Annotations: config.Annotations{
			config.DisplayOrderAnnotation: -4,
			config.DisplayHintAnnotation:  config.DisplayHintOneOf,
			config.CategoryAnnotation:     "Updates",
		},
	})
	if err != nil {
		return err
	}

	err = config.Register(&config.Option{
		Name: "Update Channel",
		Key:  UpdateChannelKey,
		Description: "Choose where software updates come from. \"Community\" uses the localized releases of the Portmaster RUS " +
			"repository and only replaces the UI bundle and the core binary. \"Official\" disables the RUS update channel and " +
			"lets the upstream updater install Safing binaries, which removes the localization. \"Off\" disables software " +
			"update checks entirely.",
		OptType:         config.OptTypeString,
		ExpertiseLevel:  config.ExpertiseLevelExpert,
		ReleaseLevel:    config.ReleaseLevelStable,
		RequiresRestart: false,
		DefaultValue:    UpdateChannelCommunity,
		PossibleValues: []config.PossibleValue{
			{
				Name:        "Community",
				Description: "Localized releases from the Portmaster RUS repository (recommended).",
				Value:       UpdateChannelCommunity,
			},
			{
				Name:        "Official",
				Description: "Upstream Safing releases. Replaces the localization and the excluded folders feature.",
				Value:       UpdateChannelOfficial,
			},
			{
				Name:        "Off",
				Description: "Do not check for or install any software updates.",
				Value:       UpdateChannelOff,
			},
		},
		Annotations: config.Annotations{
			config.DisplayOrderAnnotation: -3,
			config.DisplayHintAnnotation:  config.DisplayHintOneOf,
			config.CategoryAnnotation:     "Updates",
		},
	})
	if err != nil {
		return err
	}

	err = config.Register(&config.Option{
		Name:            "Automatic Software Updates",
		Key:             enableSoftwareUpdatesKey,
		Description:     "Automatically check for and download software updates. This does not include intelligence data updates.",
		OptType:         config.OptTypeBool,
		ExpertiseLevel:  config.ExpertiseLevelExpert,
		ReleaseLevel:    config.ReleaseLevelStable,
		RequiresRestart: false,
		DefaultValue:    true,
		Annotations: config.Annotations{
			config.DisplayOrderAnnotation: -12,
			config.CategoryAnnotation:     "Updates",
		},
	})
	if err != nil {
		return err
	}

	err = config.Register(&config.Option{
		Name:            "Automatic Intelligence Data Updates",
		Key:             enableIntelUpdatesKey,
		Description:     "Automatically check for and download intelligence data updates. This includes filter lists, geo-ip data, and more. Does not include software updates.",
		OptType:         config.OptTypeBool,
		ExpertiseLevel:  config.ExpertiseLevelExpert,
		ReleaseLevel:    config.ReleaseLevelStable,
		RequiresRestart: false,
		DefaultValue:    true,
		Annotations: config.Annotations{
			config.DisplayOrderAnnotation: -11,
			config.CategoryAnnotation:     "Updates",
		},
	})
	if err != nil {
		return err
	}

	return nil
}

func initUpdateConfig() {
	releaseChannel = config.Concurrent.GetAsString(ReleaseChannelKey, ReleaseChannelStable)
	updateChannel = config.Concurrent.GetAsString(UpdateChannelKey, UpdateChannelCommunity)
	enableSoftwareUpdates = config.Concurrent.GetAsBool(enableSoftwareUpdatesKey, true)
	enableIntelUpdates = config.Concurrent.GetAsBool(enableIntelUpdatesKey, true)

	initialReleaseChannel = releaseChannel()

	module.instance.Config().EventConfigChange.AddCallback("configure updates", func(wc *mgr.WorkerCtx, s struct{}) (cancel bool, err error) {
		configureUpdates()
		return false, nil
	})
	configureUpdates()
}

func configureUpdates() {
	channel := updateChannel()

	// Configure the community update channel. It always knows the binary and
	// backup directories and the version of the running core.
	err := community.Configure(community.Config{
		BinDir:    module.instance.BinDir(),
		DataDir:   module.instance.DataDir(),
		BackupDir: filepath.Join(module.instance.DataDir(), community.DefaultBackupDirName),
		// Кэш документа релиза с его ETag: повторная проверка не тратит лимит
		// GitHub, а при 403/429 канал показывает последнюю известную версию
		// вместо ошибки.
		CacheFile:      filepath.Join(module.instance.DataDir(), "ru-update-cache.json"),
		CurrentVersion: info.VersionWithRevision(),
	})
	if err != nil {
		log.Warningf("core: failed to configure the community update channel: %s", err)
	}

	// The official updater is only active on the official channel. On the
	// community channel it would replace our localized binaries, and on "off"
	// no software update check should happen at all.
	officialChannel := channel == UpdateChannelOfficial
	autoCheck := enableSoftwareUpdates() && officialChannel

	var binaryIndexURLs []string
	if officialChannel {
		binaryIndexURLs = configure.GetBinaryUpdateURLs(releaseChannel())
	}

	module.instance.BinaryUpdates().Configure(autoCheck, binaryIndexURLs)
	module.instance.IntelUpdates().Configure(enableIntelUpdates(), configure.DefaultIntelIndexURLs)
}
