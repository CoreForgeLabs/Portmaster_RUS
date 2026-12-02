package config

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"strings"
	"sync"
)

// Saving the configuration is additive.
//
// A save reads the configuration file, replaces the nodes of the options whose
// value changed and removes the nodes of options that were explicitly deleted.
// Every other node of the file is kept as it is: values that failed to load,
// keys that this version of Portmaster does not know and entries that were added
// by hand survive a save. Rewriting the file from the active values alone - what
// SaveConfig used to do - silently dropped all of them as soon as any other
// setting was changed.
//
// Only the nodes of the changed options are replaced, so edits of untouched keys
// are never overwritten. The file as a whole is still serialized again, though:
// a hand written indentation or a comment-like ordering of the untouched section
// does not survive a save, only its values do.

// pendingConfigChange is the change of a single option that still has to reach
// the configuration file.
type pendingConfigChange struct {
	// deleted marks an option that was explicitly deleted and that therefore has
	// to be removed from the file instead of being written to it. Values that
	// merely failed to load are never marked, so they are kept in the file.
	deleted bool

	// generation counts the recordings of the change, so that a change that was
	// recorded again while a save was running is not dropped as saved. A save
	// compares the whole record, therefore only the exact recording it saw in its
	// snapshot is forgotten.
	generation uint64
}

var (
	pendingConfigChanges     = make(map[string]pendingConfigChange)
	pendingConfigChangesLock sync.Mutex

	// pendingConfigChangeGeneration is the counter behind the generation of a
	// pending change. It is guarded by pendingConfigChangesLock.
	pendingConfigChangeGeneration uint64
)

// markConfigKeyChanged records that the active value of key changed and has to be
// written to the configuration file by the next SaveConfig.
func markConfigKeyChanged(key string) {
	pendingConfigChangesLock.Lock()
	defer pendingConfigChangesLock.Unlock()

	pendingConfigChangeGeneration++
	pendingConfigChanges[key] = pendingConfigChange{generation: pendingConfigChangeGeneration}
}

// markConfigKeyDeleted records that key was explicitly deleted and has to be
// removed from the configuration file by the next SaveConfig.
func markConfigKeyDeleted(key string) {
	pendingConfigChangesLock.Lock()
	defer pendingConfigChangesLock.Unlock()

	pendingConfigChangeGeneration++
	pendingConfigChanges[key] = pendingConfigChange{
		deleted:    true,
		generation: pendingConfigChangeGeneration,
	}
}

// takePendingConfigChangesSnapshot returns a copy of the changes that are waiting
// to be written.
func takePendingConfigChangesSnapshot() map[string]pendingConfigChange {
	pendingConfigChangesLock.Lock()
	defer pendingConfigChangesLock.Unlock()

	snapshot := make(map[string]pendingConfigChange, len(pendingConfigChanges))
	for key, change := range pendingConfigChanges {
		snapshot[key] = change
	}

	return snapshot
}

// dropSavedPendingConfigChanges forgets the changes that were just written, but
// keeps the ones that were recorded again in the meantime: the record of a change
// carries the number of its recording, so a change that was recorded a second time
// while the save was running differs from the one in the snapshot and stays.
func dropSavedPendingConfigChanges(saved map[string]pendingConfigChange) {
	pendingConfigChangesLock.Lock()
	defer pendingConfigChangesLock.Unlock()

	for key, savedChange := range saved {
		if pendingConfigChanges[key] == savedChange {
			delete(pendingConfigChanges, key)
		}
	}
}

// resetPendingConfigChanges forgets all pending changes.
func resetPendingConfigChanges() {
	pendingConfigChangesLock.Lock()
	defer pendingConfigChangesLock.Unlock()

	pendingConfigChanges = make(map[string]pendingConfigChange)
}

// saveConfigFileLock serializes the read-modify-write cycles of the configuration
// file, so that two concurrent saves cannot drop each other's changes.
var saveConfigFileLock sync.Mutex

// configFileChanges are the changes that have to be merged into the configuration
// file on disk.
type configFileChanges struct {
	// values maps flattened option keys to the value that has to be written.
	values map[string]interface{}
	// deleted lists the flattened option keys whose node has to be removed.
	deleted []string
}

// empty reports whether there is nothing to change.
func (changes configFileChanges) empty() bool {
	return len(changes.values) == 0 && len(changes.deleted) == 0
}

// activeConfigValue returns a copy of the active value of option and whether the
// option currently has one.
func activeConfigValue(option *Option) (value interface{}, ok bool) {
	option.Lock()
	defer option.Unlock()

	if option.activeValue == nil {
		return nil, false
	}

	return copyConfigValue(option.activeValue.getData(option)), true
}

// copyConfigValue copies a configuration value, so that it can be written after
// the lock of its option was released.
func copyConfigValue(value interface{}) interface{} {
	if stringArray, ok := value.([]string); ok {
		return append([]string(nil), stringArray...)
	}

	return value
}

// configValuesEqual reports whether two active values of an option are equal.
func configValuesEqual(a, b *valueCache) bool {
	if a == nil || b == nil {
		return a == nil && b == nil
	}

	if a.boolVal != b.boolVal || a.intVal != b.intVal || a.stringVal != b.stringVal {
		return false
	}

	if len(a.stringArrayVal) != len(b.stringArrayVal) {
		return false
	}
	for pos, entry := range a.stringArrayVal {
		if b.stringArrayVal[pos] != entry {
			return false
		}
	}

	return true
}

// loadConfigFileTree reads the current configuration file. It reports whether the
// file exists. Numbers are kept in their exact representation, so a number that
// is not written is also not changed.
func loadConfigFileTree() (tree map[string]interface{}, fileExists bool, err error) {
	data, readErr := os.ReadFile(configFilePath)
	switch {
	case readErr == nil:
	case errors.Is(readErr, fs.ErrNotExist):
		return make(map[string]interface{}), false, nil
	default:
		return nil, false, fmt.Errorf("failed to read %s: %w", configFilePath, readErr)
	}

	// A configuration file that was edited with an editor that writes a byte order
	// mark (Notepad does) must still load and save: the mark is not part of the
	// JSON document.
	data = TrimUTF8BOM(data)

	tree = make(map[string]interface{})
	if len(bytes.TrimSpace(data)) == 0 {
		return tree, true, nil
	}

	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.UseNumber()
	if err := decoder.Decode(&tree); err != nil {
		return nil, false, fmt.Errorf("failed to parse %s: %w", configFilePath, err)
	}
	// Reject trailing data, just like json.Unmarshal would do.
	var trailing interface{}
	if err := decoder.Decode(&trailing); !errors.Is(err, io.EOF) {
		return nil, false, fmt.Errorf("failed to parse %s: unexpected data after the configuration object", configFilePath)
	}
	if tree == nil {
		tree = make(map[string]interface{})
	}

	return tree, true, nil
}

// writeConfigFileTree replaces the configuration file with the given tree. The
// file is written atomically, so a reader either sees the old or the new content.
func writeConfigFileTree(tree map[string]interface{}) error {
	data, err := json.MarshalIndent(tree, "", "  ")
	if err != nil {
		return fmt.Errorf("failed to serialize the configuration: %w", err)
	}

	if err := writeFileAtomically(configFilePath, data, 0o600); err != nil {
		return fmt.Errorf("failed to write %s: %w", configFilePath, err)
	}

	return nil
}

// applyConfigFileChanges writes and removes the nodes of the given changes in
// tree.
func applyConfigFileChanges(tree map[string]interface{}, changes configFileChanges) {
	for key, value := range changes.values {
		PutValueIntoHierarchicalConfig(tree, key, value)
	}

	for _, key := range changes.deleted {
		deleteConfigValueFromFileTree(tree, key)
	}
}

// mergeConfigFileChanges reads the configuration file, applies changes to it and
// writes it back.
func mergeConfigFileChanges(changes configFileChanges) error {
	saveConfigFileLock.Lock()
	defer saveConfigFileLock.Unlock()

	tree, _, err := loadConfigFileTree()
	if err != nil {
		return err
	}

	applyConfigFileChanges(tree, changes)

	return writeConfigFileTree(tree)
}

// deleteConfigValueFromFileTree removes the node of the flattened key from tree.
// Sections that become empty are removed as well, so a deleted option does not
// leave an empty object behind. It reports whether a node was removed.
func deleteConfigValueFromFileTree(tree map[string]interface{}, key string) bool {
	return deleteConfigValueParts(tree, strings.Split(key, "/"))
}

func deleteConfigValueParts(tree map[string]interface{}, parts []string) bool {
	if len(parts) == 0 {
		return false
	}

	if len(parts) == 1 {
		if _, ok := tree[parts[0]]; !ok {
			return false
		}
		delete(tree, parts[0])
		return true
	}

	subMap, ok := tree[parts[0]].(map[string]interface{})
	if !ok {
		return false
	}

	removed := deleteConfigValueParts(subMap, parts[1:])
	if removed && len(subMap) == 0 {
		delete(tree, parts[0])
	}

	return removed
}
