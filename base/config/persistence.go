package config

import (
	"bytes"
	"encoding/json"
	"fmt"
	"os"
	"path"
	"strings"
	"sync"

	"github.com/safing/portmaster/base/log"
)

var (
	configFilePath string

	loadedConfigValidationErrors     []*ValidationError
	loadedConfigValidationErrorsLock sync.Mutex
)

// GetLoadedConfigValidationErrors returns the encountered validation errors
// from the last time loading config from disk.
func GetLoadedConfigValidationErrors() []*ValidationError {
	loadedConfigValidationErrorsLock.Lock()
	defer loadedConfigValidationErrorsLock.Unlock()

	return loadedConfigValidationErrors
}

func loadConfig(requireValidConfig bool) error {
	// check if persistence is configured
	if configFilePath == "" {
		return nil
	}

	// read config file
	data, err := os.ReadFile(configFilePath)
	if err != nil {
		return err
	}

	// convert to map
	newValues, err := JSONToMap(data)
	if err != nil {
		return err
	}

	// Apply the loaded values while the loading flag is set. Validation
	// functions use it to skip checks that may block on external resources, for
	// example stat-ing a folder on an unavailable network share: the service
	// must be able to report that it is running before the service manager
	// times the start out.
	var validationErrors []*ValidationError
	err = WithConfigLoading(func() error {
		var requiresRestart bool

		validationErrors, requiresRestart = ReplaceConfig(newValues)
		_ = requiresRestart

		return nil
	})
	if err != nil {
		return err
	}

	if requireValidConfig && len(validationErrors) > 0 {
		return fmt.Errorf("encountered %d validation errors during config loading", len(validationErrors))
	}

	// Save validation errors.
	loadedConfigValidationErrorsLock.Lock()
	defer loadedConfigValidationErrorsLock.Unlock()
	loadedConfigValidationErrors = validationErrors

	// The file is the source of the loaded values now. Changes that were marked
	// before the configuration was read must not be written back on top of it.
	resetPendingConfigChanges()

	return nil
}

// SaveConfig saves the current configuration to file.
//
// Saving is additive: the file on disk is read first and only the nodes of the
// options whose active value changed since the last save are updated. A node that
// is missing in the file is written as well, so that a lost or truncated file is
// restored. Everything else stays as it is on disk, no matter whether it failed
// to load, is unknown to this version or was added by hand. Options that were
// explicitly deleted are removed from the file. The file is written atomically
// (temporary file, fsync and rename), so a crash cannot leave a half written
// configuration behind.
//
// It will acquire a read-lock on the global options registry
// lock and must lock each option!
func SaveConfig() error {
	optionsLock.RLock()
	defer optionsLock.RUnlock()

	// check if persistence is configured
	if configFilePath == "" {
		return nil
	}

	// Serialize the read-modify-write cycle of the configuration file, so that
	// two concurrent saves cannot drop each other's changes.
	saveConfigFileLock.Lock()
	defer saveConfigFileLock.Unlock()

	// Get the changes that were made in memory since the last save.
	pendingChanges := takePendingConfigChangesSnapshot()

	// Read the file first: its content decides which nodes still have to be
	// written and everything else is kept as it is.
	tree, fileExists, err := loadConfigFileTree()
	if err != nil {
		log.Errorf("config: failed to save config: %s", err)
		return err
	}

	// Collect the nodes that have to be written or removed.
	changes := configFileChanges{
		values: make(map[string]interface{}),
	}
	existingValues := Flatten(tree)
	for key, option := range options {
		change, isPending := pendingChanges[key]

		if isPending && change.deleted {
			changes.deleted = append(changes.deleted, key)
			continue
		}

		if !isPending && fileExists {
			// The value did not change in memory. Keep the node of the file, even
			// if it differs from the active value, for example because it could not
			// be loaded or because it was edited by hand.
			if _, ok := existingValues[key]; ok {
				continue
			}
		}

		value, hasValue := activeConfigValue(option)
		if !hasValue {
			if isPending {
				// The value was dropped in memory after it was marked for writing,
				// so the file must not keep it either.
				changes.deleted = append(changes.deleted, key)
			}
			continue
		}
		changes.values[key] = value
	}

	if changes.empty() && fileExists {
		// There is nothing to do and the file is fine: leave it untouched, so that
		// saving does not reformat the rest of the file without any need.
		return nil
	}

	applyConfigFileChanges(tree, changes)

	if err := writeConfigFileTree(tree); err != nil {
		log.Errorf("config: failed to save config: %s", err)
		return err
	}

	// The changes are on disk now and must not be written again.
	dropSavedPendingConfigChanges(pendingChanges)

	return nil
}

// JSONToMap parses and flattens a hierarchical json object. A leading byte order
// mark is ignored, so a file that was written by an editor like Notepad loads.
func JSONToMap(jsonData []byte) (map[string]interface{}, error) {
	loaded := make(map[string]interface{})
	err := json.Unmarshal(TrimUTF8BOM(jsonData), &loaded)
	if err != nil {
		return nil, err
	}

	return Flatten(loaded), nil
}

// utf8BOM is the byte order mark that some editors put in front of a UTF-8 file.
var utf8BOM = []byte{0xEF, 0xBB, 0xBF}

// TrimUTF8BOM returns data without a leading UTF-8 byte order mark. The JSON
// decoder rejects the mark, so it has to be removed before parsing.
func TrimUTF8BOM(data []byte) []byte {
	return bytes.TrimPrefix(data, utf8BOM)
}

// Flatten returns a flattened copy of the given hierarchical config.
func Flatten(config map[string]interface{}) (flattenedConfig map[string]interface{}) {
	flattenedConfig = make(map[string]interface{})
	flattenMap(flattenedConfig, config, "")
	return flattenedConfig
}

func flattenMap(rootMap, subMap map[string]interface{}, subKey string) {
	for key, entry := range subMap {

		// get next level key
		subbedKey := path.Join(subKey, key)

		// check for next subMap
		nextSub, ok := entry.(map[string]interface{})
		if ok {
			flattenMap(rootMap, nextSub, subbedKey)
		} else {
			// only set if not on root level
			rootMap[subbedKey] = entry
		}
	}
}

// MapToJSON expands a flattened map and returns it as json.
func MapToJSON(config map[string]interface{}) ([]byte, error) {
	return json.MarshalIndent(Expand(config), "", "  ")
}

// Expand returns a hierarchical copy of the given flattened config.
func Expand(flattenedConfig map[string]interface{}) (config map[string]interface{}) {
	config = make(map[string]interface{})
	for key, entry := range flattenedConfig {
		PutValueIntoHierarchicalConfig(config, key, entry)
	}
	return config
}

// PutValueIntoHierarchicalConfig injects a configuration entry into an hierarchical config map. Conflicting entries will be replaced.
func PutValueIntoHierarchicalConfig(config map[string]interface{}, key string, value interface{}) {
	parts := strings.Split(key, "/")

	// create/check maps for all parts except the last one
	subMap := config
	for i, part := range parts {
		if i == len(parts)-1 {
			// do not process the last part,
			// which is not a map, but the value key itself
			break
		}

		var nextSubMap map[string]interface{}
		// get value
		value, ok := subMap[part]
		if !ok {
			// create new map and assign it
			nextSubMap = make(map[string]interface{})
			subMap[part] = nextSubMap
		} else {
			nextSubMap, ok = value.(map[string]interface{})
			if !ok {
				// create new map and assign it
				nextSubMap = make(map[string]interface{})
				subMap[part] = nextSubMap
			}
		}

		// assign for next parts loop
		subMap = nextSubMap
	}

	// assign value to last submap
	subMap[parts[len(parts)-1]] = value
}

// CleanFlattenedConfig removes all inexistent configuration options from the given flattened config map.
func CleanFlattenedConfig(flattenedConfig map[string]interface{}) {
	optionsLock.RLock()
	defer optionsLock.RUnlock()

	for key := range flattenedConfig {
		_, ok := options[key]
		if !ok {
			delete(flattenedConfig, key)
		}
	}
}

// CleanHierarchicalConfig removes all inexistent configuration options from the given hierarchical config map.
func CleanHierarchicalConfig(config map[string]interface{}) {
	optionsLock.RLock()
	defer optionsLock.RUnlock()

	cleanSubMap(config, "")
}

func cleanSubMap(subMap map[string]interface{}, subKey string) (empty bool) {
	var foundValid int
	for key, value := range subMap {
		value, ok := value.(map[string]interface{})
		if ok {
			// we found another section
			isEmpty := cleanSubMap(value, path.Join(subKey, key))
			if isEmpty {
				delete(subMap, key)
			} else {
				foundValid++
			}
			continue
		}

		// we found an option value
		if strings.Contains(key, "/") {
			delete(subMap, key)
		} else {
			_, ok := options[path.Join(subKey, key)]
			if ok {
				foundValid++
			} else {
				delete(subMap, key)
			}
		}
	}
	return foundValid == 0
}
