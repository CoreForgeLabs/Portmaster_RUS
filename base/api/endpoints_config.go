package api

import (
	"github.com/safing/portmaster/base/config"
	"github.com/safing/portmaster/base/i18n"
)

func registerConfigEndpoints() error {
	if err := RegisterEndpoint(Endpoint{
		Path:        "config/options",
		Read:        PermitAnyone,
		MimeType:    MimeTypeJSON,
		StructFunc:  listConfig,
		Name:        "Export Configuration Options",
		Description: "Returns a list of all registered configuration options and their metadata. This does not include the current active or default settings. Use ?lang=ru for localized names.",
	}); err != nil {
		return err
	}

	return nil
}

// LocalizedOption is an Option with localized Name, Description, Category and
// Help.
type LocalizedOption struct {
	*config.Option
	Name        string `json:"Name"`
	Description string `json:"Description"`
	Category    string `json:"Category,omitempty"`
	Help        string `json:"Help,omitempty"`
}

// optionCategory returns the category annotation of an option.
func optionCategory(opt *config.Option) string {
	if opt == nil || opt.Annotations == nil {
		return ""
	}
	category, ok := opt.Annotations[config.CategoryAnnotation].(string)
	if !ok {
		return ""
	}
	return category
}

func listConfig(ar *Request) (i interface{}, err error) {
	// Get language from query parameter, defaulting to the global language.
	lang := ar.URL.Query().Get("lang")
	if lang == "" {
		lang = i18n.GetLanguage()
	}
	lang = i18n.NormalizeLanguage(lang)

	// Get original options.
	opts := config.ExportOptions()

	// If English or no translations, return as-is.
	// The registered options are in English, so there is nothing to translate.
	if lang == "en" {
		return opts, nil
	}

	// Create localized copies. Translation is done with the requested language
	// only and never changes the globally selected language.
	localizedOpts := make([]*LocalizedOption, 0, len(opts))
	for _, opt := range opts {
		if localized := localizeOption(lang, opt); localized != nil {
			localizedOpts = append(localizedOpts, localized)
		}
	}

	return localizedOpts, nil
}

// localizeOption returns a copy of the option with the fields that have a
// translation in the given language replaced. Fields without a translation fall
// back to the English values of the option.
func localizeOption(lang string, opt *config.Option) *LocalizedOption {
	if opt == nil {
		return nil
	}

	return &LocalizedOption{
		Option:      opt,
		Name:        i18n.GetConfigNameFor(lang, opt.Key, opt.Name),
		Description: i18n.GetConfigDescriptionFor(lang, opt.Key, opt.Description),
		Category:    i18n.GetConfigCategoryFor(lang, opt.Key, optionCategory(opt)),
		Help:        i18n.GetConfigHelpFor(lang, opt.Key, opt.Help),
	}
}
