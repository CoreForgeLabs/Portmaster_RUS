package config

import (
	"strings"
	"testing"
)

// TestPendingConfigChangeRecordedDuringSaveIsKept reproduces the loss of a
// configuration change that is recorded while a save is running: the save must
// only forget the recording it saw in its snapshot, not a newer one.
func TestPendingConfigChangeRecordedDuringSaveIsKept(t *testing.T) {
	resetPendingConfigChanges()
	t.Cleanup(resetPendingConfigChanges)

	markConfigKeyChanged("test/count")
	snapshot := takePendingConfigChangesSnapshot()
	if len(snapshot) != 1 {
		t.Fatalf("expected one pending change, got %d", len(snapshot))
	}

	// Another writer (the API and the GUI save concurrently) changes the same
	// option while the file is being written.
	markConfigKeyChanged("test/count")

	dropSavedPendingConfigChanges(snapshot)

	pending := takePendingConfigChangesSnapshot()
	change, ok := pending["test/count"]
	if !ok {
		t.Fatal("the change that was recorded during the save was dropped: it would never reach the configuration file")
	}
	if change.generation == snapshot["test/count"].generation {
		t.Fatalf("expected a new generation for the recorded change, got %d", change.generation)
	}
}

// TestPendingConfigDeleteRecordedDuringSaveIsKept makes sure that a deletion that
// was recorded during a save is not dropped either.
func TestPendingConfigDeleteRecordedDuringSaveIsKept(t *testing.T) {
	resetPendingConfigChanges()
	t.Cleanup(resetPendingConfigChanges)

	markConfigKeyChanged("test/count")
	snapshot := takePendingConfigChangesSnapshot()

	markConfigKeyDeleted("test/count")

	dropSavedPendingConfigChanges(snapshot)

	pending := takePendingConfigChangesSnapshot()
	change, ok := pending["test/count"]
	if !ok {
		t.Fatal("the deletion that was recorded during the save was dropped")
	}
	if !change.deleted {
		t.Fatal("expected the recorded change to be a deletion")
	}
}

// TestLoadConfigFileTreeIgnoresByteOrderMark covers a configuration file that was
// edited with an editor that writes a byte order mark (Notepad does).
func TestLoadConfigFileTreeIgnoresByteOrderMark(t *testing.T) {
	useAdditiveConfigFile(t, "\ufeff{\n  \"core\": {\n    \"debug\": true\n  }\n}\n")

	tree, fileExists, err := loadConfigFileTree()
	if err != nil {
		t.Fatalf("loading a configuration file with a byte order mark failed: %v", err)
	}
	if !fileExists {
		t.Fatal("expected the configuration file to be reported as existing")
	}

	values := Flatten(tree)
	if values["core/debug"] != true {
		t.Fatalf("expected the value to be loaded, got %#v", values)
	}
}

// TestJSONToMapIgnoresByteOrderMark covers the load path of the configuration.
func TestJSONToMapIgnoresByteOrderMark(t *testing.T) {
	values, err := JSONToMap([]byte("\ufeff{\"core\":{\"level\":3}}"))
	if err != nil {
		t.Fatalf("parsing a configuration with a byte order mark failed: %v", err)
	}
	if values["core/level"] == nil {
		t.Fatalf("expected the value to be parsed, got %#v", values)
	}
}

// TestSplitValidationCodeTagHandlesTagInValue covers a rejected value that itself
// contains the opening sequence of a code tag: the tag must still be found and the
// value must come back unchanged.
func TestSplitValidationCodeTagHandlesTagInValue(t *testing.T) {
	path := `C:\games [code=not-exists x=1]`
	params := map[string]string{ParamEntry: "2", ParamPath: path}

	validationError := newValidationError(&Option{Key: "filter/excludePaths"},
		NewCodedValidationError(CodeNotExists, params, "entry #%d: folder does not exist", 2))
	message := validationError.Error()

	text, code, parsedParams, ok := SplitValidationCodeTag(message)
	if !ok {
		t.Fatalf("the code tag was not found in %q", message)
	}
	if code != CodeNotExists {
		t.Fatalf("expected the code %q, got %q", CodeNotExists, code)
	}
	if parsedParams[ParamPath] != path {
		t.Fatalf("the path came back changed: %q instead of %q", parsedParams[ParamPath], path)
	}
	if parsedParams[ParamEntry] != "2" {
		t.Fatalf("expected the entry 2, got %q", parsedParams[ParamEntry])
	}
	if strings.Contains(text, "code=") {
		t.Fatalf("the text still contains the tag: %q", text)
	}
	if !strings.HasSuffix(text, "folder does not exist") {
		t.Fatalf("the text was cut in the middle: %q", text)
	}
}
