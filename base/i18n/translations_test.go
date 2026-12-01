package i18n

import (
	"strings"
	"testing"
)

// TestUpdateChannelTranslation verifies that the RUS only update channel
// option is translated in every shipped language, so that the GUI never shows
// the raw English description of the core on a localized installation.
func TestUpdateChannelTranslation(t *testing.T) {
	if err := Init(); err != nil {
		t.Fatalf("failed to initialize the translations: %s", err)
	}

	const key = "core/updateChannel"

	for _, lang := range Languages() {
		translation := GetConfigTranslationFor(lang, key)
		if translation == nil {
			t.Fatalf("the translation of %q is missing in %s.json", key, lang)
		}
		if translation.Name == "" {
			t.Errorf("%s: name of %q is empty", lang, key)
		}
		if translation.Description == "" {
			t.Errorf("%s: description of %q is empty", lang, key)
		}
		if translation.Category == "" {
			t.Errorf("%s: category of %q is empty", lang, key)
		}
	}

	ru := GetConfigTranslationFor("ru", key)
	if ru == nil || ru.Category == "" {
		t.Errorf("the Russian translation of %q has no category", key)
	}
	if name := GetConfigNameFor("ru", key, ""); name == "" {
		t.Errorf("GetConfigNameFor returned no name for %q", key)
	}
}

// TestConfigTranslationsCoverAllLanguages verifies that every shipped language
// has the full set of config keys with a non-empty name and description. This is
// the contract behind /api/v1/config: a missing key shows the raw English
// description of the core instead of the localized one.
func TestConfigTranslationsCoverAllLanguages(t *testing.T) {
	if err := Init(); err != nil {
		t.Fatalf("failed to initialize the translations: %s", err)
	}

	translationsMu.RLock()
	en := translations["en"]
	langs := append([]string(nil), SupportedLanguages...)
	translationsMu.RUnlock()

	if en == nil {
		t.Fatal("the English translations were not loaded")
	}
	if len(langs) < 2 {
		t.Fatalf("expected more than one language, got %d", len(langs))
	}

	for _, lang := range langs {
		translationsMu.RLock()
		current := translations[lang]
		translationsMu.RUnlock()
		if current == nil {
			t.Errorf("the %s translations were not loaded", lang)
			continue
		}

		for key := range en.Config {
			entry, ok := current.Config[key]
			if !ok {
				t.Errorf("%s.json: the config key %q is missing", lang, key)
				continue
			}
			if entry.Name == "" || entry.Description == "" {
				t.Errorf("%s.json: the config key %q has an empty name or description", lang, key)
			}
			if en.Config[key].Category != "" && entry.Category == "" {
				t.Errorf("%s.json: the config key %q has no category", lang, key)
			}
		}
		for key := range current.Config {
			if _, ok := en.Config[key]; !ok {
				t.Errorf("%s.json: the config key %q is not in en.json", lang, key)
			}
		}
	}
}

// TestSupportedLanguagesDetected verifies that languages are discovered from the
// embedded files instead of a hardcoded list.
func TestSupportedLanguagesDetected(t *testing.T) {
	if err := Init(); err != nil {
		t.Fatalf("failed to initialize the translations: %s", err)
	}

	langs := Languages()
	if len(langs) == 0 || langs[0] != "en" {
		t.Fatalf("expected English to come first, got %v", langs)
	}
	for _, want := range []string{"en", "ru", "de", "zh-CN", "pt-BR", "ja"} {
		found := false
		for _, lang := range langs {
			if lang == want {
				found = true
				break
			}
		}
		if !found {
			t.Errorf("language %q was not detected", want)
		}
	}
	if !IsSupported("ru") || IsSupported("tlh") {
		t.Errorf("IsSupported does not work: ru=%v tlh=%v", IsSupported("ru"), IsSupported("tlh"))
	}
}

// TestNormalizeLanguageRegionCodes verifies that regional and encoded language
// tags resolve to the shipped language files instead of silently falling back
// to English - the GUI sends codes like "zh-CN" and "pt-BR".
func TestNormalizeLanguageRegionCodes(t *testing.T) {
	if err := Init(); err != nil {
		t.Fatalf("failed to initialize the translations: %s", err)
	}

	cases := map[string]string{
		"ru":            "ru",
		"ru-RU":         "ru",
		"ru_RU.UTF-8":   "ru",
		"RU":            "ru",
		"zh-CN":         "zh-CN",
		"zh-cn":         "zh-CN",
		"pt-BR":         "pt-BR",
		"pt_br":         "pt-BR",
		"zh-Hans":       "zh-CN",
		"en-GB":         "en",
		"":              "en",
		"tlh":           "en",
		"  de-DE  ":     "de",
	}

	for in, want := range cases {
		if got := NormalizeLanguage(in); got != want {
			t.Errorf("NormalizeLanguage(%q) = %q, want %q", in, got, want)
		}
	}

	if err := SetLanguage("zh-cn"); err != nil {
		t.Errorf("SetLanguage(\"zh-cn\") returned an error: %s", err)
	}
	if got := GetLanguage(); got != "zh-CN" {
		t.Errorf("GetLanguage() = %q after SetLanguage(\"zh-cn\"), want \"zh-CN\"", got)
	}
	if err := SetLanguage("en"); err != nil {
		t.Errorf("SetLanguage(\"en\") returned an error: %s", err)
	}
	if err := SetLanguage("tlh"); err == nil || !strings.Contains(err.Error(), "not supported") {
		t.Errorf("SetLanguage(\"tlh\") should fail, got: %v", err)
	}
}
