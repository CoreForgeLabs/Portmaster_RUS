package config

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"testing"
)

// useTestConfigFile points the config package at a temporary config file and
// restores the previous path afterwards.
func useTestConfigFile(t *testing.T, content string) string {
	t.Helper()

	directory := t.TempDir()
	path := filepath.Join(directory, "config.json")
	if content != "" {
		if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
			t.Fatalf("failed to write the test config file: %v", err)
		}
	}

	previous := configFilePath
	configFilePath = path
	t.Cleanup(func() { configFilePath = previous })

	return path
}

// readJSONFile reads the given file as a hierarchical JSON map.
func readJSONFile(t *testing.T, path string) map[string]interface{} {
	t.Helper()

	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("failed to read %s: %v", path, err)
	}

	var tree map[string]interface{}
	if err := json.Unmarshal(data, &tree); err != nil {
		t.Fatalf("failed to parse %s (%q): %v", path, data, err)
	}

	return tree
}

// TestPatchConfigFileValuePreservesOtherEntries is the regression test for the
// startup repair that used to rewrite the whole configuration file with
// SaveConfig: every value that failed to load and every unknown key disappeared
// from the file. Patching a single node must keep all of them.
func TestPatchConfigFileValuePreservesOtherEntries(t *testing.T) {
	// Not parallel: the tests in this file share the package level configFilePath.

	initial := "{\n" +
		"  \"filter\": {\"excludePaths\": [\"C:\\\\old-games\"]},\n" +
		"  \"core\": {\"devMode\": \"not-a-bool\", \"expertiseLevel\": 2},\n" +
		"  \"some\": {\"unknown\": 1},\n" +
		"  \"custom\": {\"list\": [1, 2, 3]}\n" +
		"}"

	path := useTestConfigFile(t, initial)

	if err := patchConfigFileValue("filter/excludePaths", []string{"D:\\games"}); err != nil {
		t.Fatalf("patchConfigFileValue returned an error: %v", err)
	}

	tree := readJSONFile(t, path)

	filter, ok := tree["filter"].(map[string]interface{})
	if !ok {
		t.Fatalf("the filter section is missing: %#v", tree)
	}
	excludePaths, ok := filter["excludePaths"].([]interface{})
	if !ok || len(excludePaths) != 1 || excludePaths[0] != "D:\\games" {
		t.Errorf("filter/excludePaths = %#v, want the patched value", filter["excludePaths"])
	}

	core, ok := tree["core"].(map[string]interface{})
	if !ok {
		t.Fatalf("the core section is missing: %#v", tree)
	}
	if core["devMode"] != "not-a-bool" {
		t.Errorf("core/devMode = %#v, want the value that failed to load", core["devMode"])
	}
	if core["expertiseLevel"] != float64(2) {
		t.Errorf("core/expertiseLevel = %#v, want 2", core["expertiseLevel"])
	}

	some, ok := tree["some"].(map[string]interface{})
	if !ok || some["unknown"] != float64(1) {
		t.Errorf("some/unknown was lost: %#v", tree["some"])
	}

	custom, ok := tree["custom"].(map[string]interface{})
	if !ok {
		t.Fatalf("the custom section was lost: %#v", tree)
	}
	if list, ok := custom["list"].([]interface{}); !ok || len(list) != 3 {
		t.Errorf("custom/list was lost: %#v", custom["list"])
	}
}

// TestPatchConfigFileValueKeepsBrokenFile verifies that a config file that
// cannot be parsed is never overwritten, because that would destroy the data
// that could not be read.
func TestPatchConfigFileValueKeepsBrokenFile(t *testing.T) {
	// Not parallel: the tests in this file share the package level configFilePath.

	const broken = "{ this is not json"
	path := useTestConfigFile(t, broken)

	err := patchConfigFileValue("filter/excludePaths", []string{"D:\\games"})
	if err == nil {
		t.Fatal("patching a broken config file must fail")
	}

	data, readErr := os.ReadFile(path)
	if readErr != nil {
		t.Fatalf("failed to read the config file: %v", readErr)
	}
	if string(data) != broken {
		t.Errorf("the broken config file was modified: %q", data)
	}
}

// TestPatchConfigFileValueCreatesMissingFile verifies that the patch creates a
// minimal configuration file when none exists yet.
func TestPatchConfigFileValueCreatesMissingFile(t *testing.T) {
	// Not parallel: the tests in this file share the package level configFilePath.

	path := useTestConfigFile(t, "")

	if err := patchConfigFileValue("filter/excludePaths", []string{}); err != nil {
		t.Fatalf("patchConfigFileValue returned an error: %v", err)
	}

	tree := readJSONFile(t, path)
	filter, ok := tree["filter"].(map[string]interface{})
	if !ok {
		t.Fatalf("the filter section is missing: %#v", tree)
	}
	list, ok := filter["excludePaths"].([]interface{})
	if !ok || len(list) != 0 {
		t.Errorf("filter/excludePaths = %#v, want an empty list", filter["excludePaths"])
	}
}

// TestIsConfigLoading tests the flag that tells validation functions whether
// values are being read from the configuration file.
func TestIsConfigLoading(t *testing.T) {
	t.Parallel()

	if IsConfigLoading() {
		t.Fatal("IsConfigLoading must be false outside of loading the configuration")
	}

	inside := false
	err := WithConfigLoading(func() error {
		inside = IsConfigLoading()

		// The flag is counted, so nested calls stay inside.
		return WithConfigLoading(func() error {
			if !IsConfigLoading() {
				t.Error("IsConfigLoading must be true in a nested loading scope")
			}
			return nil
		})
	})
	if err != nil {
		t.Fatalf("WithConfigLoading returned an error: %v", err)
	}
	if !inside {
		t.Error("IsConfigLoading must be true while the configuration is loaded")
	}
	if IsConfigLoading() {
		t.Error("IsConfigLoading must be false again after loading finished")
	}

	// The flag must be reset even if the loaded function fails.
	_ = WithConfigLoading(func() error { return errors.New("test error") })
	if IsConfigLoading() {
		t.Error("IsConfigLoading must be false after a failed loading run")
	}
}

// TestValidateValueWithoutValidationFunc verifies that a repaired value is type
// checked but no longer validated by the option's own ValidationFunc, which is
// the part that may touch the filesystem.
func TestValidateValueWithoutValidationFunc(t *testing.T) {
	t.Parallel()

	validationCalls := 0
	option := &Option{
		Key:          "test/repaired-value",
		Name:         "Repaired Value",
		OptType:      OptTypeStringArray,
		DefaultValue: []string{},
		ValidationFunc: func(_ interface{}) error {
			validationCalls++
			return errors.New("validation must not run for repaired values")
		},
	}

	// The regular validation calls the function and therefore fails.
	if _, err := validateValue(option, []string{"a"}); err == nil {
		t.Fatal("validateValue must call the validation function")
	}
	if validationCalls != 1 {
		t.Fatalf("the validation function was called %d times, want 1", validationCalls)
	}

	// The repaired value path checks the type but skips the function.
	valueCache, err := validateValueWithoutValidationFunc(option, []string{"a"})
	if err != nil {
		t.Fatalf("validateValueWithoutValidationFunc returned an error: %v", err)
	}
	if !reflect.DeepEqual(valueCache.stringArrayVal, []string{"a"}) {
		t.Errorf("cached value = %#v, want [a]", valueCache.stringArrayVal)
	}
	if validationCalls != 1 {
		t.Errorf("the validation function was called %d times, want still 1", validationCalls)
	}

	// A value of the wrong type is still rejected.
	if _, err := validateValueWithoutValidationFunc(option, 42); err == nil {
		t.Error("a value of the wrong type must still be rejected")
	}
}
