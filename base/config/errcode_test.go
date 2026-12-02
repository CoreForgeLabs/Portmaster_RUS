package config

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
	"testing"
)

// TestValidationErrorCodesAreStable pins the values of the codes. They are the
// contract with the user interface and with older clients, so they must never
// change; new codes may only be added.
func TestValidationErrorCodesAreStable(t *testing.T) {
	t.Parallel()

	want := map[ValidationErrorCode]string{
		CodeNotAbsolute:  "not-absolute",
		CodeIsRoot:       "is-root",
		CodeNotExists:    "not-exists",
		CodeNotDir:       "not-dir",
		CodeCannotAccess: "cannot-access",
		CodeTooLong:      "too-long",
		CodeTooMany:      "too-many",
		CodeDuplicate:    "duplicate",
		CodeInvalidChars: "invalid-chars",
		CodeEmpty:        "empty",
	}

	for code, text := range want {
		if string(code) != text {
			t.Errorf("code %q = %q, want %q", code, string(code), text)
		}
		if !code.Known() {
			t.Errorf("code %q must be known", code)
		}
	}

	if ValidationErrorCode("no-such-code").Known() {
		t.Error("an unknown code must not be reported as known")
	}
}

// TestEncodeValidationCodeTag verifies the wire format of the code tag: the
// code, the sorted parameters and the quoting of values that contain
// characters which are used as separators.
func TestEncodeValidationCodeTag(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name   string
		code   ValidationErrorCode
		params map[string]string
		want   string
	}{
		{
			name: "no code",
			want: "",
		},
		{
			name: "code only",
			code: CodeTooMany,
			want: " [code=too-many]",
		},
		{
			name:   "bare values",
			code:   CodeNotExists,
			params: map[string]string{ParamEntry: "2", ParamPath: `C:\Games`},
			want:   ` [code=not-exists entry=2 path=C:\Games]`,
		},
		{
			name:   "params are sorted by name",
			code:   CodeTooLong,
			params: map[string]string{ParamLimit: "1024", ParamPath: "/home/user"},
			want:   " [code=too-long limit=1024 path=/home/user]",
		},
		{
			name:   "values with spaces are quoted",
			code:   CodeNotDir,
			params: map[string]string{ParamPath: `C:\Program Files\App`},
			want:   ` [code=not-dir path="C:\\Program Files\\App"]`,
		},
		{
			name:   "values with separators are quoted",
			code:   CodeInvalidChars,
			params: map[string]string{ParamPath: "a]b c=d\"e"},
			want:   ` [code=invalid-chars path="a]b c=d\"e"]`,
		},
	}

	for _, test := range tests {
		test := test
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()

			got := EncodeValidationCodeTag(test.code, test.params)
			if got != test.want {
				t.Errorf("tag = %q, want %q", got, test.want)
			}
		})
	}
}

// TestSplitValidationCodeTag verifies that the tag is cut off and that its
// content is read back, including values that had to be quoted.
func TestSplitValidationCodeTag(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name       string
		message    string
		wantText   string
		wantCode   ValidationErrorCode
		wantParams map[string]string
		wantOK     bool
	}{
		{
			name:     "no tag",
			message:  `entry #2 ("C:\\Gone"): folder does not exist`,
			wantText: `entry #2 ("C:\\Gone"): folder does not exist`,
		},
		{
			name:     "empty message",
			message:  "",
			wantText: "",
		},
		{
			name:     "code only",
			message:  "too many folders [code=too-many]",
			wantText: "too many folders",
			wantCode: CodeTooMany,
			wantOK:   true,
		},
		{
			name:       "bare params",
			message:    `entry #2 (C:\Gone): folder does not exist [code=not-exists entry=2 path=C:\Gone]`,
			wantText:   `entry #2 (C:\Gone): folder does not exist`,
			wantCode:   CodeNotExists,
			wantParams: map[string]string{ParamEntry: "2", ParamPath: `C:\Gone`},
			wantOK:     true,
		},
		{
			name:       "quoted values with spaces",
			message:    `cannot access [code=not-dir path="C:\\Program Files\\App"]`,
			wantText:   "cannot access",
			wantCode:   CodeNotDir,
			wantParams: map[string]string{ParamPath: `C:\Program Files\App`},
			wantOK:     true,
		},
		{
			name:       "quoted values with separators",
			message:    `odd [code=invalid-chars path="a]b c=d\"e"]`,
			wantText:   "odd",
			wantCode:   CodeInvalidChars,
			wantParams: map[string]string{ParamPath: `a]b c=d"e`},
			wantOK:     true,
		},
		{
			// a message that only looks like a tag must not be cut off
			name:     "malformed tag",
			message:  "broken [code=]",
			wantText: "broken [code=]",
		},
		{
			name:     "malformed parameter",
			message:  "broken [code=too-many nope]",
			wantText: "broken [code=too-many nope]",
		},
	}

	for _, test := range tests {
		test := test
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()

			text, code, params, ok := SplitValidationCodeTag(test.message)
			if text != test.wantText {
				t.Errorf("text = %q, want %q", text, test.wantText)
			}
			if ok != test.wantOK {
				t.Fatalf("found = %v, want %v", ok, test.wantOK)
			}
			if code != test.wantCode {
				t.Errorf("code = %q, want %q", code, test.wantCode)
			}
			if len(params) != len(test.wantParams) {
				t.Fatalf("params = %#v, want %#v", params, test.wantParams)
			}
			for key, value := range test.wantParams {
				if params[key] != value {
					t.Errorf("param %q = %q, want %q", key, params[key], value)
				}
			}

			// Stripping must always return the text without the tag.
			if stripped := StripValidationCodeTag(test.message); stripped != test.wantText {
				t.Errorf("stripped = %q, want %q", stripped, test.wantText)
			}
		})
	}
}

// TestValidationCodeRoundTrip verifies that a tag that was produced by the core
// is read back exactly.
func TestValidationCodeRoundTrip(t *testing.T) {
	t.Parallel()

	cases := []struct {
		code   ValidationErrorCode
		params map[string]string
	}{
		{CodeNotAbsolute, map[string]string{ParamEntry: "1", ParamPath: "games"}},
		{CodeIsRoot, map[string]string{ParamEntry: "1", ParamPath: `C:\`}},
		{CodeNotExists, map[string]string{ParamEntry: "3", ParamPath: `C:\Program Files\Gone`}},
		{CodeTooMany, map[string]string{ParamLimit: "64"}},
		{CodeInvalidChars, map[string]string{ParamPath: "a b]c=d"}},
	}

	for _, test := range cases {
		test := test
		t.Run(string(test.code), func(t *testing.T) {
			t.Parallel()

			message := "reason" + EncodeValidationCodeTag(test.code, test.params)
			text, code, params, ok := SplitValidationCodeTag(message)
			if !ok {
				t.Fatalf("%q was not recognized as a coded message", message)
			}
			if text != "reason" {
				t.Errorf("text = %q, want %q", text, "reason")
			}
			if code != test.code {
				t.Errorf("code = %q, want %q", code, test.code)
			}
			for key, value := range test.params {
				if params[key] != value {
					t.Errorf("param %q = %q, want %q", key, params[key], value)
				}
			}
		})
	}
}

// TestExtractValidationCode verifies that the code is found through wrapped
// errors and that errors without a code are reported as such.
func TestExtractValidationCode(t *testing.T) {
	t.Parallel()

	coded := NewCodedValidationError(CodeNotExists, map[string]string{ParamPath: `C:\Gone`}, "folder %q does not exist", `C:\Gone`)

	code, params, ok := ExtractValidationCode(coded)
	if !ok || code != CodeNotExists || params[ParamPath] != `C:\Gone` {
		t.Fatalf("ExtractValidationCode = %q, %#v, %v", code, params, ok)
	}

	// the message of the coded error stays plain, the tag is only added by the
	// ValidationError that is sent over the API
	if strings.Contains(coded.Error(), "code=") {
		t.Errorf("the message of the coded error must not contain the tag: %q", coded.Error())
	}
	if !strings.Contains(coded.Error(), "does not exist") {
		t.Errorf("message = %q, want it to contain the reason", coded.Error())
	}

	// wrapping the coded error keeps the code available
	wrapped := fmt.Errorf("entry #2 (%q): %w", `C:\Gone`, coded)
	code, params, ok = ExtractValidationCode(wrapped)
	if !ok || code != CodeNotExists || params[ParamPath] != `C:\Gone` {
		t.Fatalf("wrapped error: code = %q, %#v, %v", code, params, ok)
	}
	if !strings.HasPrefix(wrapped.Error(), "entry #2") {
		t.Errorf("message = %q, want it to start with the entry", wrapped.Error())
	}

	// plain errors do not have a code
	if code, params, ok = ExtractValidationCode(errors.New("plain")); ok || code != "" || params != nil {
		t.Errorf("plain error reported as coded: %q, %#v, %v", code, params, ok)
	}
	if _, _, ok = ExtractValidationCode(nil); ok {
		t.Error("nil was reported as a coded error")
	}

	// an empty code is not a code
	if _, _, ok = ExtractValidationCode(NewCodedValidationError("", nil, "no code")); ok {
		t.Error("an empty code was reported as a coded error")
	}

	// the parameters are copied, so the caller can not change the error
	_, copyOfParams, _ := ExtractValidationCode(wrapped)
	copyOfParams[ParamPath] = `D:\Other`
	if _, again, _ := ExtractValidationCode(wrapped); again[ParamPath] != `C:\Gone` {
		t.Errorf("the parameters of the error were changed: %#v", again)
	}
}

// TestValidationErrorCarriesCode verifies that a coded error of the validation
// function arrives in the ValidationError of the option, that the message is
// unchanged and that the code travels as a tag at the end of the message.
func TestValidationErrorCarriesCode(t *testing.T) {
	t.Parallel()

	const path = `C:\Program Files\Gone`
	option := &Option{
		Key:          "test/excludePaths",
		Name:         "Test Excluded Folders",
		Description:  "test option",
		OptType:      OptTypeStringArray,
		DefaultValue: []string{},
		ValidationFunc: func(value interface{}) error {
			paths, ok := value.([]string)
			if !ok {
				return errors.New("expected a list of paths")
			}
			for pos, entry := range paths {
				if entry == "games" {
					return fmt.Errorf("entry #%d (%q): %w", pos+1, entry,
						NewCodedValidationError(CodeNotAbsolute, map[string]string{
							ParamEntry: fmt.Sprint(pos + 1),
							ParamPath:  entry,
						}, "path is not absolute"))
				}
				if entry == path {
					return fmt.Errorf("entry #%d (%q): %w", pos+1, entry,
						WrapCodedValidationError(CodeNotExists, map[string]string{
							ParamEntry: fmt.Sprint(pos + 1),
							ParamPath:  entry,
						}, os.ErrNotExist))
				}
			}
			return nil
		},
	}

	_, vErr := validateValue(option, []string{`C:\Games`, "games"})
	if vErr == nil {
		t.Fatal("the validation of a relative path must fail")
	}
	if vErr.Code != CodeNotAbsolute {
		t.Errorf("code = %q, want %q", vErr.Code, CodeNotAbsolute)
	}
	if vErr.Params[ParamPath] != "games" || vErr.Params[ParamEntry] != "2" {
		t.Errorf("params = %#v", vErr.Params)
	}

	// The message is the same as before the code was introduced, followed by
	// the code tag: older clients keep seeing the text, newer ones can cut the
	// tag off.
	const wantText = `validation of test/excludePaths failed: entry #2 ("games"): path is not absolute`
	text, code, params, ok := SplitValidationCodeTag(vErr.Error())
	if !ok {
		t.Fatalf("the message of the validation error has no code tag: %q", vErr.Error())
	}
	if text != wantText {
		t.Errorf("message = %q, want %q", text, wantText)
	}
	if code != CodeNotAbsolute || params[ParamPath] != "games" {
		t.Errorf("tag = %q, %#v", code, params)
	}
	if vErr.Error() == text {
		t.Error("the raw message must still contain the tag for older clients")
	}

	// A coded error that wraps an error keeps the message of the wrapped error.
	_, vErr = validateValue(option, []string{path})
	if vErr == nil {
		t.Fatal("the validation of a missing folder must fail")
	}
	if vErr.Code != CodeNotExists {
		t.Errorf("code = %q, want %q", vErr.Code, CodeNotExists)
	}
	if !strings.Contains(vErr.Err.Error(), "does not exist") {
		t.Errorf("message = %q, want the text of the wrapped error", vErr.Err.Error())
	}

	// Errors of the type check do not have a code, so the message stays as it
	// was: no tag, nothing to translate.
	_, vErr = validateValue(option, "not a list")
	if vErr == nil {
		t.Fatal("a string must not be accepted for a string array option")
	}
	if vErr.Code != "" || vErr.Params != nil {
		t.Errorf("typed error has a code: %q, %#v", vErr.Code, vErr.Params)
	}
	if strings.Contains(vErr.Error(), "code=") {
		t.Errorf("the message of an uncoded error must not contain a tag: %q", vErr.Error())
	}
}

// TestValidationErrorJSON verifies that the code and the parameters are part of
// the JSON form of the error, which is what the HTTP API endpoints return.
func TestValidationErrorJSON(t *testing.T) {
	t.Parallel()

	vErr := newValidationError(&Option{Key: "test/key"}, fmt.Errorf("entry #1 (%q): %w", `C:\`,
		NewCodedValidationError(CodeIsRoot, map[string]string{ParamPath: `C:\`}, "filesystem roots cannot be excluded")))

	encoded, err := json.Marshal(vErr)
	if err != nil {
		t.Fatalf("failed to encode the error: %v", err)
	}

	var decoded map[string]any
	if err := json.Unmarshal(encoded, &decoded); err != nil {
		t.Fatalf("failed to decode the error: %v", err)
	}
	if decoded["code"] != string(CodeIsRoot) {
		t.Errorf("code = %v, want %q", decoded["code"], CodeIsRoot)
	}
	params, ok := decoded["params"].(map[string]any)
	if !ok {
		t.Fatalf("params = %v, want an object", decoded["params"])
	}
	if params[ParamPath] != `C:\` {
		t.Errorf("params = %#v", params)
	}

	// the tag is only added to the message, the code itself is not part of the
	// message of the error
	if strings.Contains(vErr.Err.Error(), "code=") {
		t.Errorf("the reason of the error contains the tag: %q", vErr.Err.Error())
	}
}
