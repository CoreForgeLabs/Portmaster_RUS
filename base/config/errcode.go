package config

import (
	"errors"
	"fmt"
	"sort"
	"strconv"
	"strings"
	"unicode"
)

// ValidationErrorCode is the stable, machine readable identifier of a class of
// validation errors.
//
// The codes are part of the API contract: the user interface maps them to a
// translated message (the keys are called "config.errors.<code>" in the
// dictionaries) and never has to parse the English text of the error. A code
// must never be renamed, only new codes may be added.
type ValidationErrorCode string

// The validation error codes of the Portmaster configuration. The values are
// shared with the user interface and with older clients, which only read the
// "message" field, so they must not change.
const (
	// CodeNotAbsolute is used for a path that is not absolute, for example
	// "games" or "..\games".
	CodeNotAbsolute ValidationErrorCode = "not-absolute"
	// CodeIsRoot is used for a path that denotes a filesystem root, for example
	// "C:\", "/" or the root of a UNC share.
	CodeIsRoot ValidationErrorCode = "is-root"
	// CodeNotExists is used for a path that does not exist (anymore).
	CodeNotExists ValidationErrorCode = "not-exists"
	// CodeNotDir is used for a path that exists but is not a folder.
	CodeNotDir ValidationErrorCode = "not-dir"
	// CodeCannotAccess is used for a path or folder that exists but can not be
	// read, for example because of missing permissions or an unavailable
	// network share.
	CodeCannotAccess ValidationErrorCode = "cannot-access"
	// CodeTooLong is used for a value that is longer than the allowed limit.
	CodeTooLong ValidationErrorCode = "too-long"
	// CodeTooMany is used for a list that has more entries than the allowed
	// limit.
	CodeTooMany ValidationErrorCode = "too-many"
	// CodeDuplicate is used for a value that is already part of a list.
	CodeDuplicate ValidationErrorCode = "duplicate"
	// CodeInvalidChars is used for a value with characters that are not
	// allowed, for example a NUL byte in a path.
	CodeInvalidChars ValidationErrorCode = "invalid-chars"
	// CodeEmpty is used for an empty value where a value is required.
	CodeEmpty ValidationErrorCode = "empty"
	// CodeInvalidFormat is used for a value that does not match the required
	// format of the option: a value that does not match the validation regex of
	// the option, a list entry of the wrong type or a DNS server that can not be
	// parsed.
	CodeInvalidFormat ValidationErrorCode = "invalid-format"
	// CodeNotAllowed is used for a value that is not one of the allowed values of
	// the option (its list of possible values).
	CodeNotAllowed ValidationErrorCode = "not-allowed"
)

// validationErrorCodes holds all known codes. Codes are only added, never
// removed or renamed.
var validationErrorCodes = map[ValidationErrorCode]struct{}{
	CodeNotAbsolute:   {},
	CodeIsRoot:        {},
	CodeNotExists:     {},
	CodeNotDir:        {},
	CodeCannotAccess:  {},
	CodeTooLong:       {},
	CodeTooMany:       {},
	CodeDuplicate:     {},
	CodeInvalidChars:  {},
	CodeEmpty:         {},
	CodeInvalidFormat: {},
	CodeNotAllowed:    {},
}

// Known reports whether the code is one of the defined validation error codes.
func (code ValidationErrorCode) Known() bool {
	_, ok := validationErrorCodes[code]
	return ok
}

// Parameter names that the validation error codes use. The user interface
// interpolates them into the translated message, therefore the names are part
// of the API contract, too.
const (
	// ParamPath is the path that was rejected.
	ParamPath = "path"
	// ParamEntry is the number of the rejected list entry, starting at 1.
	ParamEntry = "entry"
	// ParamLimit is the limit that was hit (characters or number of entries).
	ParamLimit = "limit"
)

// ValidationCoder is implemented by errors that carry a machine readable code
// and its parameters on top of the human readable message.
//
// The interface is used with errors.As, so the code may be wrapped by any
// number of fmt.Errorf("%w") layers: the message stays with the wrapper, the
// code is taken from the innermost coded error.
type ValidationCoder interface {
	error

	// ValidationCode returns the machine readable code of the error class.
	ValidationCode() ValidationErrorCode

	// ValidationParams returns the parameters of the code, for example the
	// rejected path. It may be nil.
	ValidationParams() map[string]string
}

// CodedValidationError is an error with a stable machine readable code and its
// parameters.
//
// It is meant to be wrapped, because the message of a validation error usually
// names the entry that was rejected:
//
//	return fmt.Errorf("entry #%d (%q): %w", pos+1, path,
//		config.NewCodedValidationError(config.CodeNotExists,
//			map[string]string{"entry": strconv.Itoa(pos + 1), "path": path},
//			"folder does not exist"))
type CodedValidationError struct {
	// code is the machine readable code of the error class.
	code ValidationErrorCode

	// params are the parameters of the code, for example the rejected path.
	params map[string]string

	// message is the human readable reason, without any code.
	message string

	// cause is the wrapped error, if the coded error wraps one.
	cause error
}

// NewCodedValidationError creates an error with a machine readable code. The
// message is formatted with the given format and arguments and stays the same
// as it was before the code was introduced.
func NewCodedValidationError(code ValidationErrorCode, params map[string]string, format string, args ...any) *CodedValidationError {
	return &CodedValidationError{
		code:    code,
		params:  copyValidationParams(params),
		message: formatMessage(format, args...),
	}
}

// WrapCodedValidationError wraps an existing error with a machine readable
// code. The message of the wrapped error is kept.
func WrapCodedValidationError(code ValidationErrorCode, params map[string]string, err error) *CodedValidationError {
	if err == nil {
		return nil
	}

	return &CodedValidationError{
		code:    code,
		params:  copyValidationParams(params),
		message: err.Error(),
		cause:   err,
	}
}

// formatMessage formats the message of the coded error and keeps a plain
// message as it is.
func formatMessage(format string, args ...any) string {
	if len(args) == 0 {
		return format
	}
	return fmt.Sprintf(format, args...)
}

// Error implements the error interface. The message does not contain the code:
// the code is only added to the message that is sent over the API, see
// DryValidationError.Error.
func (err *CodedValidationError) Error() string {
	return err.message
}

// Unwrap returns the wrapped error, if there is one.
func (err *CodedValidationError) Unwrap() error {
	return err.cause
}

// ValidationCode returns the machine readable code of the error class.
func (err *CodedValidationError) ValidationCode() ValidationErrorCode {
	return err.code
}

// ValidationParams returns the parameters of the code.
func (err *CodedValidationError) ValidationParams() map[string]string {
	return copyValidationParams(err.params)
}

// copyValidationParams returns a copy of the given parameters, so that the
// caller can not change the parameters of an error afterwards.
func copyValidationParams(params map[string]string) map[string]string {
	if len(params) == 0 {
		return nil
	}

	copied := make(map[string]string, len(params))
	for key, value := range params {
		copied[key] = value
	}
	return copied
}

// ExtractValidationCode returns the machine readable code and its parameters of
// the given error, if it carries one. The error may wrap the coded error with
// any number of fmt.Errorf("%w") layers.
func ExtractValidationCode(err error) (code ValidationErrorCode, params map[string]string, ok bool) {
	if err == nil {
		return "", nil, false
	}

	var coder ValidationCoder
	if !errors.As(err, &coder) {
		return "", nil, false
	}

	code = coder.ValidationCode()
	if code == "" {
		return "", nil, false
	}

	return code, copyValidationParams(coder.ValidationParams()), true
}

// The code tag of a validation error message.
//
// The configuration is saved over the WebSocket API, which transports an error
// as a plain string and has no field for structured data. Older clients only
// read this string, so the message must stay readable and unchanged; the code
// is therefore appended as a small tag at the end of the message:
//
//	validation of filter/excludePaths failed: entry #2 ("C:\Gone"): folder does not exist [code=not-exists entry=2 path="C:\Gone"]
//
// Clients that know the tag cut it off before the text is shown to the user.
const (
	codeTagOpen  = " [code="
	codeTagClose = "]"
)

// EncodeValidationCodeTag returns the code tag of the given code and
// parameters, including the leading space. It returns an empty string if there
// is no code.
//
// The format is stable and part of the API: " [code=<code>" followed by the
// parameters as " <key>=<value>" and a closing "]". A value is written as a Go
// quoted string unless it only consists of characters that can not be confused
// with the separators.
func EncodeValidationCodeTag(code ValidationErrorCode, params map[string]string) string {
	if code == "" {
		return ""
	}

	var builder strings.Builder
	builder.WriteString(codeTagOpen)
	builder.WriteString(string(code))

	for _, key := range sortedParamNames(params) {
		builder.WriteByte(' ')
		builder.WriteString(key)
		builder.WriteByte('=')
		builder.WriteString(encodeCodeTagValue(params[key]))
	}

	builder.WriteString(codeTagClose)
	return builder.String()
}

// SplitValidationCodeTag splits the code tag off the given message. It returns
// the message without the tag and the code with its parameters. The last return
// value reports whether a tag was found.
//
// The returned message is the text that should be shown to the user.
func SplitValidationCodeTag(message string) (text string, code ValidationErrorCode, params map[string]string, ok bool) {
	if !strings.HasSuffix(message, codeTagClose) {
		return message, "", nil, false
	}

	// A value of the tag - a path, for example - may itself contain the opening
	// sequence of a tag. The last opening sequence is therefore not necessarily
	// the start of the tag: every candidate is parsed and only accepted if it
	// encodes back to exactly the suffix that was found. A candidate from inside a
	// value does not encode back to itself, so it is skipped and the search
	// continues with the next one to the left.
	for start := strings.LastIndex(message, codeTagOpen); start >= 0; start = strings.LastIndex(message[:start], codeTagOpen) {
		candidateCode, candidateParams, parsed := parseCodeTag(message[start+len(codeTagOpen) : len(message)-len(codeTagClose)])
		if !parsed {
			continue
		}
		if message[start:] != EncodeValidationCodeTag(candidateCode, candidateParams) {
			continue
		}

		return message[:start], candidateCode, candidateParams, true
	}

	return message, "", nil, false
}

// parseCodeTag parses the inside of a code tag: the code followed by its
// parameters as "key=value" tokens. The parameters may be nil.
func parseCodeTag(inner string) (code ValidationErrorCode, params map[string]string, ok bool) {
	tokens := splitCodeTagTokens(inner)
	if len(tokens) == 0 || tokens[0] == "" {
		return "", nil, false
	}

	code = ValidationErrorCode(tokens[0])
	for _, token := range tokens[1:] {
		key, rawValue, found := strings.Cut(token, "=")
		if !found || key == "" {
			return "", nil, false
		}
		if params == nil {
			params = make(map[string]string, len(tokens)-1)
		}
		params[key] = decodeCodeTagValue(rawValue)
	}

	return code, params, true
}

// StripValidationCodeTag returns the message without the code tag.
func StripValidationCodeTag(message string) string {
	text, _, _, _ := SplitValidationCodeTag(message)
	return text
}

// sortedParamNames returns the parameter names in a stable order, so that the
// tag of the same error is always the same text.
func sortedParamNames(params map[string]string) []string {
	names := make([]string, 0, len(params))
	for name := range params {
		names = append(names, name)
	}
	sort.Strings(names)
	return names
}

// codeTagBareRunes holds the characters that can be written without quoting.
// Spaces, quotes, brackets and the "=" separator are not allowed, everything
// else is safe to parse.
func isBareCodeTagValue(value string) bool {
	if value == "" {
		return false
	}

	for _, r := range value {
		switch {
		case unicode.IsLetter(r), unicode.IsDigit(r):
		case r == ':',
			r == '/',
			r == '\\',
			r == '.',
			r == '_',
			r == '-',
			r == '+',
			r == '@',
			r == '%',
			r == '~',
			r == ',':
		default:
			return false
		}
	}

	return true
}

// encodeCodeTagValue writes a value either bare or as a Go quoted string.
func encodeCodeTagValue(value string) string {
	if isBareCodeTagValue(value) {
		return value
	}
	return strconv.Quote(value)
}

// decodeCodeTagValue reads a value that was written by encodeCodeTagValue.
func decodeCodeTagValue(value string) string {
	if !strings.HasPrefix(value, "\"") {
		return value
	}

	if unquoted, err := strconv.Unquote(value); err == nil {
		return unquoted
	}
	return value
}

// splitCodeTagTokens splits the inside of the code tag into "key=value" tokens.
// A quoted value may contain spaces and therefore keeps the token together.
func splitCodeTagTokens(inner string) []string {
	var tokens []string
	var current strings.Builder
	quoted := false
	escaped := false

	for _, r := range inner {
		switch {
		case escaped:
			current.WriteRune(r)
			escaped = false
		case r == '\\' && quoted:
			current.WriteRune(r)
			escaped = true
		case r == '"':
			current.WriteRune(r)
			quoted = !quoted
		case r == ' ' && !quoted:
			if current.Len() > 0 {
				tokens = append(tokens, current.String())
				current.Reset()
			}
		default:
			current.WriteRune(r)
		}
	}

	if current.Len() > 0 {
		tokens = append(tokens, current.String())
	}

	return tokens
}
