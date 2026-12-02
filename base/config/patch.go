package config

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

// ApplyRepairedConfigValue stores a value that was produced by a startup repair
// of the owning module.
//
// In contrast to SetConfigOption it
//
//   - does not run the option's ValidationFunc again: a repair has already
//     normalized and checked the value, and running the full validation would
//     touch the filesystem again, which may block for many seconds on an
//     unavailable network path while the service is starting;
//   - does not let SaveConfig rewrite the whole configuration file. Only the
//     node of the given option is patched, so values that failed to load and
//     keys that this version does not know are preserved. SaveConfig only writes
//     the active values and would silently drop all of them.
//
// The value is still type checked against the option, so a repair cannot store a
// value of the wrong type. Callers must pass an already validated value.
func ApplyRepairedConfigValue(key string, value any) error {
	if value == nil {
		return fmt.Errorf("config: refusing to store a nil repaired value for %s", key)
	}

	// Update the in-memory value first, so that the running service uses the
	// repaired value right away.
	if err := applyActiveValue(key, value); err != nil {
		return err
	}

	return patchConfigFileValue(key, value)
}

// applyActiveValue sets the active value of the given option without running its
// ValidationFunc and without saving the configuration file.
func applyActiveValue(key string, value any) error {
	option, err := GetOption(key)
	if err != nil {
		return err
	}

	option.Lock()
	valueCache, vErr := validateValueWithoutValidationFunc(option, value)
	if vErr == nil {
		option.activeValue = valueCache
	}
	handleOptionUpdate(option, true)
	option.Unlock()

	if vErr != nil {
		return vErr
	}

	signalChanges()

	return nil
}

// patchConfigFileValue replaces the value of a single option in the
// configuration file on disk. Everything else in the file is left untouched, so
// no data can be lost.
//
// The file is written atomically (temporary file in the same directory and a
// rename), so a crash cannot leave a half written configuration behind. If the
// file does not exist yet, a minimal one is created. If it cannot be parsed, it
// is left alone and an error is returned: overwriting it would destroy the data
// that could not be read.
func patchConfigFileValue(key string, value any) error {
	if configFilePath == "" {
		// Persistence is not configured, there is nothing to write.
		return nil
	}

	tree := make(map[string]interface{})

	data, err := os.ReadFile(configFilePath)
	switch {
	case err == nil:
		if len(strings.TrimSpace(string(data))) > 0 {
			if unmarshalErr := json.Unmarshal(data, &tree); unmarshalErr != nil {
				return fmt.Errorf("config: failed to parse %s, not patching it: %w", configFilePath, unmarshalErr)
			}
		}
	case errors.Is(err, fs.ErrNotExist):
		// The configuration file does not exist yet; write a minimal one.
	case err != nil:
		return fmt.Errorf("config: failed to read %s: %w", configFilePath, err)
	}

	if tree == nil {
		tree = make(map[string]interface{})
	}

	// Set only the requested node, keeping every other key as it was read.
	PutValueIntoHierarchicalConfig(tree, key, value)

	data, err = json.MarshalIndent(tree, "", "  ")
	if err != nil {
		return fmt.Errorf("config: failed to serialize the patched configuration: %w", err)
	}

	if err := writeFileAtomically(configFilePath, data, 0o600); err != nil {
		return fmt.Errorf("config: failed to write %s: %w", configFilePath, err)
	}

	return nil
}

// writeFileAtomically writes data to path, replacing the file in one step, so
// that readers either see the old or the new content.
func writeFileAtomically(path string, data []byte, perm os.FileMode) error {
	directory := filepath.Dir(path)

	tmpFile, err := os.CreateTemp(directory, "."+filepath.Base(path)+".tmp-*")
	if err != nil {
		return err
	}
	tmpPath := tmpFile.Name()

	// Remove the temporary file on every failure path below.
	discard := func() {
		_ = tmpFile.Close()
		_ = os.Remove(tmpPath)
	}

	if _, err := tmpFile.Write(data); err != nil {
		discard()
		return err
	}
	if err := tmpFile.Sync(); err != nil {
		discard()
		return err
	}
	if err := tmpFile.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return err
	}
	if err := os.Chmod(tmpPath, perm); err != nil {
		_ = os.Remove(tmpPath)
		return err
	}
	if err := os.Rename(tmpPath, path); err != nil {
		_ = os.Remove(tmpPath)
		return err
	}

	return nil
}
