package config

import "sync/atomic"

// configLoading counts the number of nested callers that currently read values
// from the configuration file. It is an atomic counter, because the value is
// read by validation functions of arbitrary options.
var configLoading atomic.Int32

// IsConfigLoading reports whether configuration values are currently being read
// from the configuration file.
//
// Validation functions can use it to skip checks that may block on external
// resources, like stat-ing a folder on a network share. The configuration file
// is loaded while the service starts, and the service must be able to report
// "running" to the service manager before it times out (30 seconds by default).
// A single unavailable network path can already block for more than that.
//
// Values that come from the user (through the API or the user interface) are
// validated while IsConfigLoading reports false, so they are always checked in
// full.
func IsConfigLoading() bool {
	return configLoading.Load() > 0
}

// WithConfigLoading runs fn while IsConfigLoading reports true.
//
// It is used by loadConfig around the actual loading and may be used by tests to
// simulate the startup path. It is not meant for regular writes: a repaired
// value should use ApplyRepairedConfigValue instead, which does not run the
// (potentially blocking) validation at all.
func WithConfigLoading(fn func() error) error {
	configLoading.Add(1)
	defer configLoading.Add(-1)

	return fn()
}
