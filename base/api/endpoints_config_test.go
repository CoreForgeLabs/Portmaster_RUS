package api

import (
	"strings"
	"testing"
	"unicode"

	"github.com/safing/portmaster/base/config"
)

// TestLocalizeOptionIncludesHelp verifies that the long help text of a
// configuration option is exposed in the requested language. Before, the help
// text was English only, no matter which language the user interface used.
func TestLocalizeOptionIncludesHelp(t *testing.T) {
	t.Parallel()

	option := &config.Option{
		Key:         "filter/excludePaths",
		Name:        "Excluded Folders",
		Description: "Programs started from these folders bypass the filter.",
		Help:        "Connections of matching processes are neither filtered nor tunneled.",
	}

	localized := localizeOption("ru", option)
	if localized == nil {
		t.Fatal("localizeOption returned nil for a valid option")
	}

	if localized.Help == "" {
		t.Fatal("the localized help text is empty")
	}
	if localized.Help == option.Help {
		t.Errorf("the help text was not translated: %q", localized.Help)
	}
	if !strings.ContainsFunc(localized.Help, func(r rune) bool {
		return unicode.Is(unicode.Cyrillic, r)
	}) {
		t.Errorf("the help text is not Russian: %q", localized.Help)
	}

	// The English values are still available through the embedded option.
	if localized.Option != option {
		t.Error("localizeOption must keep the original option")
	}

	// English is the source language: without a translated help text the help
	// text of the option itself is used.
	english := localizeOption("en", option)
	if english.Help != option.Help {
		t.Errorf("English help text = %q, want %q", english.Help, option.Help)
	}

	// A language without a translated help text falls back to the English help
	// text of the option as well.
	german := localizeOption("de", option)
	if german.Help != option.Help {
		t.Errorf("German help text = %q, want the English help text", german.Help)
	}

	// An option without a help text stays without one.
	bare := localizeOption("ru", &config.Option{Key: "test/bare", Name: "Bare"})
	if bare.Help != "" {
		t.Errorf("help text of an option without help = %q, want empty", bare.Help)
	}

	// Nil options are skipped instead of panicking.
	if localizeOption("ru", nil) != nil {
		t.Error("localizeOption(nil) must return nil")
	}
}
