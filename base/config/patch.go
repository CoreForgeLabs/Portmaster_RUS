package config

import (
	"fmt"
	"os"
	"path/filepath"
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
//   - patches only the node of the given option instead of saving the whole
//     configuration, so values that failed to load and keys that this version
//     does not know are preserved. SaveConfig merges its changes in the same
//     way, but a repair must not wait for the next save.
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

	err := mergeConfigFileChanges(configFileChanges{
		values: map[string]interface{}{key: value},
	})
	if err != nil {
		return fmt.Errorf("config: failed to patch %s: %w", configFilePath, err)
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
