package i18n

import (
	"strings"
	"testing"
	"unicode"
)

// hasCyrillic reports whether the given text contains a Cyrillic letter.
func hasCyrillic(text string) bool {
	return strings.ContainsFunc(text, func(r rune) bool {
		return unicode.Is(unicode.Cyrillic, r)
	})
}

// TestConfigHelpTranslation verifies that the long help text of a configuration
// option can be translated, so that the user interface does not show an English
// text on a localized installation.
func TestConfigHelpTranslation(t *testing.T) {
	if err := Init(); err != nil {
		t.Fatalf("failed to initialize the translations: %s", err)
	}

	const key = "filter/excludePaths"
	const fallback = "English help text of the option"

	russian := GetConfigHelpFor("ru", key, fallback)
	if russian == fallback {
		t.Fatalf("the Russian help text of %q is missing", key)
	}
	if !hasCyrillic(russian) {
		t.Errorf("the Russian help text of %q does not contain Cyrillic text: %q", key, russian)
	}

	// Keywords of the help text must survive the translation, otherwise the user
	// cannot understand what the option does.
	for _, keyword := range []string{"DNS", "64", "Windows"} {
		if !strings.Contains(russian, keyword) {
			t.Errorf("the Russian help text of %q lost the keyword %q: %q", key, keyword, russian)
		}
	}

	// English is the source language: its help text comes from the option itself,
	// so no copy in en.json may shadow it and drift away from the real text.
	if got := GetConfigHelpFor("en", key, fallback); got != fallback {
		t.Errorf("the English help text of %q = %q, want the help text of the option", key, got)
	}

	// A language without a translated help text falls back to the help text of
	// the option.
	if got := GetConfigHelpFor("de", key, fallback); got != fallback {
		t.Errorf("the German help text of %q = %q, want the fallback", key, got)
	}

	// An unknown key falls back to the given help text.
	if got := GetConfigHelpFor("ru", "test/unknown-option", fallback); got != fallback {
		t.Errorf("the help text of an unknown option = %q, want the fallback", got)
	}
}

// TestConfigHelpUsesGlobalLanguage verifies the convenience variant that uses
// the globally selected language.
func TestConfigHelpUsesGlobalLanguage(t *testing.T) {
	if err := Init(); err != nil {
		t.Fatalf("failed to initialize the translations: %s", err)
	}

	previous := GetLanguage()
	defer func() {
		if err := SetLanguage(previous); err != nil {
			t.Fatalf("failed to restore the language: %v", err)
		}
	}()

	if err := SetLanguage("ru"); err != nil {
		t.Fatalf("failed to select Russian: %v", err)
	}

	help := GetConfigHelp("filter/excludePaths", "fallback")
	if help == "fallback" {
		t.Fatal("the Russian help text is missing")
	}
	if !hasCyrillic(help) {
		t.Errorf("the help text is not Russian: %q", help)
	}
}
