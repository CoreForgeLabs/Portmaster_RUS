package config

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// The tests in this file use the package level option registry and the package
// level config file path, so they must not run in parallel.

// useAdditiveConfigFile points the config package at a new temporary config file
// with the given content and drops all pending config changes. An empty content
// creates no file at all.
func useAdditiveConfigFile(t *testing.T, content string) string {
	t.Helper()

	path := filepath.Join(t.TempDir(), "config.json")
	if content != "" {
		if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
			t.Fatalf("failed to write the test config file: %v", err)
		}
	}

	previousPath := configFilePath
	configFilePath = path
	t.Cleanup(func() { configFilePath = previousPath })

	resetPendingConfigChanges()

	return path
}

// readAdditiveConfigFile returns the raw content of the config file.
func readAdditiveConfigFile(t *testing.T, path string) string {
	t.Helper()

	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("failed to read the config file: %v", err)
	}

	return string(data)
}

// readAdditiveConfigTree parses the config file.
func readAdditiveConfigTree(t *testing.T, path string) map[string]interface{} {
	t.Helper()

	var tree map[string]interface{}
	if err := json.Unmarshal([]byte(readAdditiveConfigFile(t, path)), &tree); err != nil {
		t.Fatalf("failed to parse the config file: %v", err)
	}

	return tree
}

// additiveConfigSection returns the section under the given keys and fails the
// test if it is missing.
func additiveConfigSection(t *testing.T, tree map[string]interface{}, keys ...string) map[string]interface{} {
	t.Helper()

	for _, key := range keys {
		section, ok := tree[key].(map[string]interface{})
		if !ok {
			t.Fatalf("the section %q is missing: %#v", key, tree)
		}
		tree = section
	}

	return tree
}

// useAdditiveTestOptions replaces the option registry for the duration of a test
// and drops all pending config changes afterwards.
func useAdditiveTestOptions(t *testing.T) {
	t.Helper()

	optionsLock.Lock()
	previousOptions := options
	options = make(map[string]*Option)
	optionsLock.Unlock()

	resetPendingConfigChanges()

	t.Cleanup(func() {
		optionsLock.Lock()
		options = previousOptions
		optionsLock.Unlock()
		resetPendingConfigChanges()

		// Loading a test config may have recorded validation errors.
		loadedConfigValidationErrorsLock.Lock()
		loadedConfigValidationErrors = nil
		loadedConfigValidationErrorsLock.Unlock()
	})

	if err := Register(&Option{
		Name:            "Test Name",
		Key:             "test/name",
		Description:     "Option for the additive saving tests.",
		OptType:         OptTypeString,
		DefaultValue:    "alpha",
		ValidationRegex: "^(alpha|beta)$",
	}); err != nil {
		t.Fatalf("failed to register test/name: %v", err)
	}
	if err := Register(&Option{
		Name:         "Test Count",
		Key:          "test/count",
		Description:  "Option for the additive saving tests.",
		OptType:      OptTypeInt,
		DefaultValue: 0,
	}); err != nil {
		t.Fatalf("failed to register test/count: %v", err)
	}
	if err := Register(&Option{
		Name:         "Test Enabled",
		Key:          "test/enabled",
		Description:  "Option for the additive saving tests.",
		OptType:      OptTypeBool,
		DefaultValue: false,
	}); err != nil {
		t.Fatalf("failed to register test/enabled: %v", err)
	}
	if err := Register(&Option{
		Name:         "Test List",
		Key:          "test/list",
		Description:  "Option for the additive saving tests.",
		OptType:      OptTypeStringArray,
		DefaultValue: []string{},
	}); err != nil {
		t.Fatalf("failed to register test/list: %v", err)
	}
	if err := Register(&Option{
		Name:         "Solo Leaf",
		Key:          "solo/leaf",
		Description:  "Option for the additive saving tests.",
		OptType:      OptTypeString,
		DefaultValue: "x",
	}); err != nil {
		t.Fatalf("failed to register solo/leaf: %v", err)
	}
}

// TestSaveConfigKeepsUnknownAndUnloadableValues is the regression test for the
// reported bug: saving one setting used to rewrite the whole file from the active
// values, which dropped every value that failed to load and every key that this
// version does not know.
func TestSaveConfigKeepsUnknownAndUnloadableValues(t *testing.T) {
	useAdditiveTestOptions(t)

	path := useAdditiveConfigFile(t, `{
  "custom": {
    "list": [
      1,
      2,
      3
    ],
    "nested": {
      "deep": true
    }
  },
  "legacy": "value from an older version",
  "test": {
    "enabled": null,
    "name": "gamma"
  }
}`)

	// Load the file: "test/name" holds a value that is not allowed and
	// "test/enabled" holds null, so neither can become an active value.
	if err := loadConfig(false); err != nil {
		t.Fatalf("loadConfig returned an error: %v", err)
	}
	if len(GetLoadedConfigValidationErrors()) == 0 {
		t.Fatal("loading the test config must report validation errors")
	}

	// Saving any other setting must not drop the values that failed to load.
	if err := SetConfigOption("test/count", 3); err != nil {
		t.Fatalf("SetConfigOption returned an error: %v", err)
	}

	tree := readAdditiveConfigTree(t, path)
	testSection := additiveConfigSection(t, tree, "test")
	if testSection["count"] != float64(3) {
		t.Errorf("test/count = %#v, want 3", testSection["count"])
	}
	if testSection["name"] != "gamma" {
		t.Errorf("the value that failed to load was lost: test/name = %#v", testSection["name"])
	}
	if _, ok := testSection["enabled"]; !ok {
		t.Error("the entry with the null value was lost")
	}

	if tree["legacy"] != "value from an older version" {
		t.Errorf("the unknown top level key was lost: %#v", tree["legacy"])
	}
	customSection := additiveConfigSection(t, tree, "custom")
	if deep, ok := additiveConfigSection(t, customSection, "nested")["deep"]; !ok || deep != true {
		t.Errorf("the unknown nested key was lost: %#v", customSection["nested"])
	}
	if list, ok := customSection["list"].([]interface{}); !ok || len(list) != 3 {
		t.Errorf("the unknown list was lost: %#v", customSection["list"])
	}
}

// TestSaveConfigKeepsUntouchedNodesUnchanged verifies that a save only rewrites
// the node it was asked to write: the rest of the file keeps its values and its
// structure. The file as a whole is serialized again, so its formatting is the
// canonical one - see TestSaveConfigNormalizesTheFormatting.
func TestSaveConfigKeepsUntouchedNodesUnchanged(t *testing.T) {
	useAdditiveTestOptions(t)

	// The initial file is formatted the way the config package writes it, so the
	// file is byte for byte the same after a save. A file with another formatting
	// is normalized instead: its values survive, its layout does not.
	const initial = `{
  "custom": {
    "keep": "me"
  },
  "test": {
    "count": 1,
    "name": "alpha"
  },
  "unknown": {
    "big": 12345678901234567890
  }
}`

	const expected = `{
  "custom": {
    "keep": "me"
  },
  "test": {
    "count": 2,
    "name": "alpha"
  },
  "unknown": {
    "big": 12345678901234567890
  }
}`

	path := useAdditiveConfigFile(t, initial)

	if err := SetConfigOption("test/count", 2); err != nil {
		t.Fatalf("SetConfigOption returned an error: %v", err)
	}

	if got := readAdditiveConfigFile(t, path); got != expected {
		t.Errorf("the config file changed more than the saved node:\ngot:\n%s\nwant:\n%s", got, expected)
	}
}

// TestSaveConfigRemovesDeletedKeyOnly verifies that an explicitly deleted option
// disappears from the file, while the rest of the file is untouched and the
// deleted key does not come back with a later save.
func TestSaveConfigRemovesDeletedKeyOnly(t *testing.T) {
	useAdditiveTestOptions(t)

	path := useAdditiveConfigFile(t, `{
  "custom": {
    "keep": "me"
  },
  "solo": {
    "leaf": "value"
  },
  "test": {
    "name": "alpha"
  }
}`)

	// Delete the only option of the "solo" section.
	if err := SetConfigOption("solo/leaf", nil); err != nil {
		t.Fatalf("SetConfigOption returned an error: %v", err)
	}

	tree := readAdditiveConfigTree(t, path)
	if section, ok := tree["solo"]; ok {
		t.Errorf("the deleted option left its section behind: %#v", section)
	}
	if additiveConfigSection(t, tree, "custom")["keep"] != "me" {
		t.Errorf("the untouched key was lost: %#v", tree["custom"])
	}
	if additiveConfigSection(t, tree, "test")["name"] != "alpha" {
		t.Errorf("the untouched value was lost: %#v", tree["test"])
	}

	// Saving another option afterwards must not resurrect the deleted key.
	if err := SetConfigOption("test/count", 5); err != nil {
		t.Fatalf("SetConfigOption returned an error: %v", err)
	}

	tree = readAdditiveConfigTree(t, path)
	if section, ok := tree["solo"]; ok {
		t.Errorf("the deleted option came back: %#v", section)
	}
	testSection := additiveConfigSection(t, tree, "test")
	if testSection["count"] != float64(5) {
		t.Errorf("test/count = %#v, want 5", testSection["count"])
	}
	if testSection["name"] != "alpha" {
		t.Errorf("the untouched value was lost: %#v", testSection["name"])
	}
}

// TestSaveConfigCreatesMissingFile verifies that saving works when the config
// file does not exist yet.
func TestSaveConfigCreatesMissingFile(t *testing.T) {
	useAdditiveTestOptions(t)

	path := useAdditiveConfigFile(t, "")

	if err := SetConfigOption("test/name", "beta"); err != nil {
		t.Fatalf("SetConfigOption returned an error: %v", err)
	}

	if _, err := os.Stat(path); err != nil {
		t.Fatalf("the config file was not created: %v", err)
	}
	if got := additiveConfigSection(t, readAdditiveConfigTree(t, path), "test")["name"]; got != "beta" {
		t.Errorf("test/name = %#v, want beta", got)
	}
}

// TestSaveConfigCreatesFileFromRuntimeValues verifies that a save without a file
// on disk writes the active values that were set at runtime.
func TestSaveConfigCreatesFileFromRuntimeValues(t *testing.T) {
	useAdditiveTestOptions(t)

	path := useAdditiveConfigFile(t, "")

	validationErrors, _ := ReplaceConfig(map[string]interface{}{
		"test/name":  "beta",
		"test/count": 7,
	})
	if len(validationErrors) > 0 {
		t.Fatalf("%d validation errors, first: %s", len(validationErrors), validationErrors[0].Error())
	}

	if err := SaveConfig(); err != nil {
		t.Fatalf("SaveConfig returned an error: %v", err)
	}

	testSection := additiveConfigSection(t, readAdditiveConfigTree(t, path), "test")
	if testSection["name"] != "beta" {
		t.Errorf("test/name = %#v, want beta", testSection["name"])
	}
	if testSection["count"] != float64(7) {
		t.Errorf("test/count = %#v, want 7", testSection["count"])
	}
}

// TestSaveConfigKeepsBrokenFile verifies that a config file that cannot be parsed
// is never overwritten - that would destroy the data that could not be read - and
// that the change is written once the file is readable again.
func TestSaveConfigKeepsBrokenFile(t *testing.T) {
	useAdditiveTestOptions(t)

	const broken = "{ this is not json"
	path := useAdditiveConfigFile(t, broken)

	err := SetConfigOption("test/count", 5)
	if err == nil {
		t.Fatal("saving over a broken config file must fail")
	}
	if got := readAdditiveConfigFile(t, path); got != broken {
		t.Errorf("the broken config file was modified: %q", got)
	}

	// Repair the file and try again: the pending change must be written now.
	const repaired = `{
  "custom": {
    "keep": "me"
  }
}`
	if writeErr := os.WriteFile(path, []byte(repaired), 0o600); writeErr != nil {
		t.Fatalf("failed to rewrite the test config file: %v", writeErr)
	}

	if err := SaveConfig(); err != nil {
		t.Fatalf("the retried SaveConfig returned an error: %v", err)
	}

	tree := readAdditiveConfigTree(t, path)
	if got := additiveConfigSection(t, tree, "test")["count"]; got != float64(5) {
		t.Errorf("test/count = %#v, want 5", got)
	}
	if got := additiveConfigSection(t, tree, "custom")["keep"]; got != "me" {
		t.Errorf("the untouched key was lost: %#v", got)
	}
}

// TestSaveConfigSequentialSavesDoNotLoseData verifies that repeated saves keep
// everything that was already in the file and that a save without any change does
// not modify the file at all.
func TestSaveConfigSequentialSavesDoNotLoseData(t *testing.T) {
	useAdditiveTestOptions(t)

	path := useAdditiveConfigFile(t, `{
  "unknown": {
    "big": 12345678901234567890
  }
}`)

	if err := SetConfigOption("test/name", "beta"); err != nil {
		t.Fatalf("SetConfigOption returned an error: %v", err)
	}
	if err := SetConfigOption("test/count", 1); err != nil {
		t.Fatalf("SetConfigOption returned an error: %v", err)
	}
	if err := SetConfigOption("test/count", 2); err != nil {
		t.Fatalf("SetConfigOption returned an error: %v", err)
	}

	firstSave := readAdditiveConfigFile(t, path)

	tree := readAdditiveConfigTree(t, path)
	testSection := additiveConfigSection(t, tree, "test")
	if testSection["name"] != "beta" {
		t.Errorf("test/name = %#v, want beta", testSection["name"])
	}
	if testSection["count"] != float64(2) {
		t.Errorf("test/count = %#v, want 2", testSection["count"])
	}
	// The number does not fit into a float64, so only the raw text can prove that
	// it survived unchanged.
	if !strings.Contains(firstSave, "12345678901234567890") {
		t.Errorf("the unknown number was lost: %s", firstSave)
	}

	// Saving again without any change must not modify the file.
	if err := SaveConfig(); err != nil {
		t.Fatalf("SaveConfig returned an error: %v", err)
	}
	if got := readAdditiveConfigFile(t, path); got != firstSave {
		t.Errorf("a save without any change modified the config file:\nbefore:\n%s\nafter:\n%s", firstSave, got)
	}
}

// TestSaveConfigAfterLoadingDoesNotRewriteTheFile verifies that values that came
// from the file are not marked as changed: saving after loading must leave the
// file alone instead of reformatting it.
func TestSaveConfigAfterLoadingDoesNotRewriteTheFile(t *testing.T) {
	useAdditiveTestOptions(t)

	// Deliberately not formatted the way the config package writes it: a save
	// without a change must not touch it.
	const initial = `{"test": {"count": 1, "name": "alpha"}}`
	path := useAdditiveConfigFile(t, initial)

	if err := loadConfig(false); err != nil {
		t.Fatalf("loadConfig returned an error: %v", err)
	}
	if err := SaveConfig(); err != nil {
		t.Fatalf("SaveConfig returned an error: %v", err)
	}

	if got := readAdditiveConfigFile(t, path); got != initial {
		t.Errorf("saving right after loading rewrote the config file: %q", got)
	}
}

// TestReplaceConfigSavesChangedValues verifies that values that are set with
// ReplaceConfig at runtime - the path used when settings are imported - are merged
// into the file and that unknown keys survive.
func TestReplaceConfigSavesChangedValues(t *testing.T) {
	useAdditiveTestOptions(t)

	path := useAdditiveConfigFile(t, `{
  "unknown": "keep me",
  "test": {
    "name": "alpha"
  }
}`)

	if err := loadConfig(false); err != nil {
		t.Fatalf("loadConfig returned an error: %v", err)
	}

	validationErrors, _ := ReplaceConfig(map[string]interface{}{
		"test/name": "beta",
	})
	if len(validationErrors) > 0 {
		t.Fatalf("%d validation errors, first: %s", len(validationErrors), validationErrors[0].Error())
	}

	if err := SaveConfig(); err != nil {
		t.Fatalf("SaveConfig returned an error: %v", err)
	}

	tree := readAdditiveConfigTree(t, path)
	if got := additiveConfigSection(t, tree, "test")["name"]; got != "beta" {
		t.Errorf("test/name = %#v, want beta", got)
	}
	if tree["unknown"] != "keep me" {
		t.Errorf("the unknown key was lost: %#v", tree["unknown"])
	}
}

// TestSaveConfigReplacesArraysAsWhole verifies that a list value replaces the
// node as a whole instead of being merged into the list that is on disk.
func TestSaveConfigReplacesArraysAsWhole(t *testing.T) {
	useAdditiveTestOptions(t)

	path := useAdditiveConfigFile(t, `{
  "custom": {
    "keep": [
      "one",
      "two"
    ]
  },
  "test": {
    "list": [
      "old"
    ]
  }
}`)

	if err := SetConfigOption("test/list", []string{"new", "entries"}); err != nil {
		t.Fatalf("SetConfigOption returned an error: %v", err)
	}

	tree := readAdditiveConfigTree(t, path)
	list, ok := additiveConfigSection(t, tree, "test")["list"].([]interface{})
	if !ok {
		t.Fatalf("test/list is not a list: %#v", additiveConfigSection(t, tree, "test")["list"])
	}
	if len(list) != 2 || list[0] != "new" || list[1] != "entries" {
		t.Errorf("test/list = %#v, want the new list as a whole", list)
	}

	// The list of the untouched key is still there.
	customList, ok := additiveConfigSection(t, tree, "custom")["keep"].([]interface{})
	if !ok || len(customList) != 2 || customList[0] != "one" || customList[1] != "two" {
		t.Errorf("the untouched list was lost: %#v", additiveConfigSection(t, tree, "custom")["keep"])
	}
}

// TestSaveConfigRejectedValueLeavesFileAlone verifies that setting a value that
// does not pass validation neither changes the memory nor the file.
func TestSaveConfigRejectedValueLeavesFileAlone(t *testing.T) {
	useAdditiveTestOptions(t)

	const initial = `{"test": {"name": "alpha"}}`
	path := useAdditiveConfigFile(t, initial)

	if err := SetConfigOption("test/name", "gamma"); err == nil {
		t.Fatal("the invalid value must be rejected")
	}

	if got := readAdditiveConfigFile(t, path); got != initial {
		t.Errorf("the rejected value modified the config file: %q", got)
	}
}

// TestSaveConfigNormalizesTheFormatting documents the actual behavior of a save:
// the values of the untouched nodes survive, but the file is written with the
// canonical formatting, so a hand written indentation does not.
func TestSaveConfigNormalizesTheFormatting(t *testing.T) {
	useAdditiveTestOptions(t)

	// Tabs and CRLF line endings, in a format the config package does not write.
	const initial = "{\r\n\t\"custom\": {\r\n\t\t\"keep\": \"me\"\r\n\t},\r\n\t\"test\": {\r\n\t\t\"name\": \"alpha\"\r\n\t}\r\n}"
	path := useAdditiveConfigFile(t, initial)

	if err := SetConfigOption("test/name", "beta"); err != nil {
		t.Fatalf("failed to set the value: %v", err)
	}
	if err := SaveConfig(); err != nil {
		t.Fatalf("failed to save the configuration: %v", err)
	}

	saved := readAdditiveConfigFile(t, path)
	if strings.Contains(saved, "\t") || strings.Contains(saved, "\r\n") {
		t.Fatalf("the file was expected to be written with the canonical formatting, got %q", saved)
	}
	if !strings.Contains(saved, "\"keep\": \"me\"") {
		t.Fatalf("the untouched node was lost: %q", saved)
	}
	if !strings.Contains(saved, "\"name\": \"beta\"") {
		t.Fatalf("the change was not written: %q", saved)
	}
}
