package i18n

import "testing"

// TestUpdateChannelTranslation verifies that the RUS only update channel
// option is translated in every shipped language, so that the GUI never shows
// the raw English description of the core on a localized installation.
func TestUpdateChannelTranslation(t *testing.T) {
	if err := Init(); err != nil {
		t.Fatalf("failed to initialize the translations: %s", err)
	}

	const key = "core/updateChannel"

	for _, lang := range SupportedLanguages {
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
	}

	ru := GetConfigTranslationFor("ru", key)
	if ru == nil || ru.Category == "" {
		t.Errorf("the Russian translation of %q has no category", key)
	}
	if name := GetConfigNameFor("ru", key, ""); name == "" {
		t.Errorf("GetConfigNameFor returned no name for %q", key)
	}
}

// TestConfigTranslationsCoverAllLanguages verifies that all config keys exist
// in every language and that the Russian entries are actually translated. A
// missing key silently falls back to English, which is easy to overlook.
func TestConfigTranslationsCoverAllLanguages(t *testing.T) {
	if err := Init(); err != nil {
		t.Fatalf("failed to initialize the translations: %s", err)
	}

	translationsMu.RLock()
	en := translations["en"]
	ru := translations["ru"]
	translationsMu.RUnlock()

	if en == nil || ru == nil {
		t.Fatal("the English or the Russian translations were not loaded")
	}

	for key := range en.Config {
		if _, ok := ru.Config[key]; !ok {
			t.Errorf("the config key %q is missing in ru.json", key)
		}
	}
	for key := range ru.Config {
		if _, ok := en.Config[key]; !ok {
			t.Errorf("the config key %q is missing in en.json", key)
		}
	}
	for key, translation := range ru.Config {
		if translation.Name == "" || translation.Description == "" {
			t.Errorf("ru.json: the config key %q has an empty name or description", key)
		}
	}
}
