// Package i18n provides internationalization support for the Portmaster.
package i18n

import (
	"embed"
	"encoding/json"
	"fmt"
	"sort"
	"strings"
	"sync"

	"github.com/safing/portmaster/base/log"
)

//go:embed translations/*.json
var translationsFS embed.FS

// Translation represents a single translation entry.
type Translation struct {
	Name        string `json:"name"`
	Description string `json:"description"`
	Category    string `json:"category,omitempty"`

	// Help is the translated long help text of a configuration option. It is
	// optional: options that do not have a translated help text fall back to the
	// English help text of the option itself.
	Help string `json:"help,omitempty"`
}

// Translations holds all translations for a language.
type Translations struct {
	Language string                 `json:"language"`
	Config   map[string]Translation `json:"config"`
	UI       map[string]string      `json:"ui"`
}

var (
	currentLang    = "en"
	translations   = make(map[string]*Translations)
	translationsMu sync.RWMutex
	initialized    bool
)

// SupportedLanguages lists the languages that ship embedded translations.
// The list is filled in Init from the embedded files: adding
// translations/<lang>.json is enough to make a language available, no code
// change is needed. English is always first, as every lookup falls back to it.
var SupportedLanguages = []string{"en"}

// detectSupportedLanguages reads the language codes from the embedded
// translations directory.
func detectSupportedLanguages() []string {
	entries, err := translationsFS.ReadDir("translations")
	if err != nil {
		log.Warningf("i18n: failed to list embedded translations: %s", err)
		return []string{"en"}
	}

	langs := make([]string, 0, len(entries))
	for _, entry := range entries {
		name := entry.Name()
		if entry.IsDir() || !strings.HasSuffix(name, ".json") {
			continue
		}
		langs = append(langs, strings.TrimSuffix(name, ".json"))
	}

	sort.Slice(langs, func(i, j int) bool {
		if langs[i] == "en" {
			return true
		}
		if langs[j] == "en" {
			return false
		}
		return langs[i] < langs[j]
	})
	return langs
}

// Languages returns a copy of the supported language codes.
func Languages() []string {
	translationsMu.RLock()
	defer translationsMu.RUnlock()
	out := make([]string, len(SupportedLanguages))
	copy(out, SupportedLanguages)
	return out
}

// IsSupported reports whether the given language code has embedded translations.
func IsSupported(lang string) bool {
	translationsMu.RLock()
	defer translationsMu.RUnlock()
	return matchLanguage(lang) != ""
}

// Init initializes the i18n system.
func Init() error {
	translationsMu.Lock()
	defer translationsMu.Unlock()

	if initialized {
		return nil
	}

	SupportedLanguages = detectSupportedLanguages()

	for _, lang := range SupportedLanguages {
		data, err := translationsFS.ReadFile(fmt.Sprintf("translations/%s.json", lang))
		if err != nil {
			log.Warningf("i18n: failed to load translations for %s: %s", lang, err)
			continue
		}

		var t Translations
		if err := json.Unmarshal(data, &t); err != nil {
			log.Warningf("i18n: failed to parse translations for %s: %s", lang, err)
			continue
		}

		t.Language = lang
		translations[lang] = &t
		log.Infof("i18n: loaded %d config translations for %s", len(t.Config), lang)
	}

	initialized = true
	return nil
}

// SetLanguage sets the current language.
func SetLanguage(lang string) error {
	translationsMu.Lock()
	defer translationsMu.Unlock()

	requested := lang
	lang = matchLanguage(lang)
	if lang == "" {
		return fmt.Errorf("i18n: language %s not supported", requested)
	}

	currentLang = lang
	log.Infof("i18n: language set to %s", lang)
	return nil
}

// GetLanguage returns the current language.
func GetLanguage() string {
	translationsMu.RLock()
	defer translationsMu.RUnlock()
	return currentLang
}

// T returns translated string for UI key.
func T(key string) string {
	translationsMu.RLock()
	defer translationsMu.RUnlock()

	if t, ok := translations[currentLang]; ok {
		if val, ok := t.UI[key]; ok {
			return val
		}
	}

	// Fallback to English
	if t, ok := translations["en"]; ok {
		if val, ok := t.UI[key]; ok {
			return val
		}
	}

	return key
}

// GetConfigTranslation returns translation for a config key.
func GetConfigTranslation(key string) *Translation {
	translationsMu.RLock()
	defer translationsMu.RUnlock()

	if t, ok := translations[currentLang]; ok {
		if val, ok := t.Config[key]; ok {
			return &val
		}
	}

	// Fallback to English
	if t, ok := translations["en"]; ok {
		if val, ok := t.Config[key]; ok {
			return &val
		}
	}

	return nil
}

// GetConfigName returns translated name for a config key.
func GetConfigName(key, fallback string) string {
	if t := GetConfigTranslation(key); t != nil && t.Name != "" {
		return t.Name
	}
	return fallback
}

// GetConfigDescription returns translated description for a config key.
func GetConfigDescription(key, fallback string) string {
	if t := GetConfigTranslation(key); t != nil && t.Description != "" {
		return t.Description
	}
	return fallback
}

// GetConfigCategory returns translated category for a config key.
func GetConfigCategory(key, fallback string) string {
	return GetConfigCategoryFor(GetLanguage(), key, fallback)
}

// GetConfigHelp returns the translated help text for a config key.
func GetConfigHelp(key, fallback string) string {
	return GetConfigHelpFor(GetLanguage(), key, fallback)
}

// NormalizeLanguage returns a supported language code for the given language
// tag and falls back to English. It accepts region and encoding suffixes, for
// example "ru", "ru-RU", "ru_RU.UTF-8" or "RU". It never changes any state.
func NormalizeLanguage(lang string) string {
	translationsMu.RLock()
	defer translationsMu.RUnlock()

	if found := matchLanguage(lang); found != "" {
		return found
	}
	return "en"
}

// matchLanguage finds the supported language code for the given tag. It accepts
// region and encoding suffixes ("ru-RU", "ru_RU.UTF-8"), matches region codes
// case-insensitively ("zh-cn" -> "zh-CN", "pt-br" -> "pt-BR") and falls back to
// the base language ("zh-Hans" -> "zh-CN"). The caller must hold the lock.
func matchLanguage(lang string) string {
	lang = strings.ToLower(strings.TrimSpace(lang))
	if lang == "" {
		return ""
	}

	// Exact match first: codes are case-insensitive.
	codes := make([]string, 0, len(translations))
	for code := range translations {
		codes = append(codes, code)
	}
	sort.Strings(codes)
	for _, code := range codes {
		if strings.EqualFold(code, lang) {
			return code
		}
	}

	// Cut region or encoding suffixes, eg. "ru-RU" or "ru_RU.UTF-8".
	base := lang
	if idx := strings.IndexAny(base, "-_.@"); idx > 0 {
		base = base[:idx]
	}
	if base == lang {
		// No suffix: nothing else to try.
		return ""
	}

	// Plain language: "ru-ru" -> "ru".
	for _, code := range codes {
		if strings.EqualFold(code, base) {
			return code
		}
	}

	// Regional file for a plain request: "zh" -> "zh-CN", "pt" -> "pt-BR".
	for _, code := range codes {
		lower := strings.ToLower(code)
		if idx := strings.IndexAny(lower, "-_"); idx > 0 && lower[:idx] == base {
			return code
		}
	}

	return ""
}

// GetConfigTranslationFor returns the translation for a config key in the given
// language. In contrast to GetConfigTranslation it does not rely on - and does
// not change - the globally selected language.
func GetConfigTranslationFor(lang, key string) *Translation {
	lang = NormalizeLanguage(lang)

	translationsMu.RLock()
	defer translationsMu.RUnlock()

	if t, ok := translations[lang]; ok {
		if val, ok := t.Config[key]; ok {
			return &val
		}
	}

	// Fallback to English, unless we already asked for it.
	if lang != "en" {
		if t, ok := translations["en"]; ok {
			if val, ok := t.Config[key]; ok {
				return &val
			}
		}
	}

	return nil
}

// GetConfigNameFor returns the translated name for a config key in the given
// language, without changing the globally selected language.
func GetConfigNameFor(lang, key, fallback string) string {
	if t := GetConfigTranslationFor(lang, key); t != nil && t.Name != "" {
		return t.Name
	}
	return fallback
}

// GetConfigDescriptionFor returns the translated description for a config key
// in the given language, without changing the globally selected language.
func GetConfigDescriptionFor(lang, key, fallback string) string {
	if t := GetConfigTranslationFor(lang, key); t != nil && t.Description != "" {
		return t.Description
	}
	return fallback
}

// GetConfigCategoryFor returns the translated category for a config key in the
// given language, without changing the globally selected language.
func GetConfigCategoryFor(lang, key, fallback string) string {
	if t := GetConfigTranslationFor(lang, key); t != nil && t.Category != "" {
		return t.Category
	}
	return fallback
}

// GetConfigHelpFor returns the translated help text for a config key in the
// given language, without changing the globally selected language. If the
// language has no translated help text, the given fallback is returned, which
// is the English help text of the option.
func GetConfigHelpFor(lang, key, fallback string) string {
	if t := GetConfigTranslationFor(lang, key); t != nil && t.Help != "" {
		return t.Help
	}
	return fallback
}
