package config

import (
	"errors"
	"fmt"
	"math"
	"reflect"
	"strconv"

	"github.com/safing/portmaster/base/log"
)

type valueCache struct {
	stringVal      string
	stringArrayVal []string
	intVal         int64
	boolVal        bool
}

func (vc *valueCache) getData(opt *Option) interface{} {
	switch opt.OptType {
	case OptTypeBool:
		return vc.boolVal
	case OptTypeInt:
		return vc.intVal
	case OptTypeString:
		return vc.stringVal
	case OptTypeStringArray:
		return vc.stringArrayVal
	case optTypeAny:
		return nil
	default:
		return nil
	}
}

// isAllowedPossibleValue checks if value is defined as a PossibleValue
// in opt. If there are not possible values defined value is considered
// allowed and nil is returned. isAllowedPossibleValue ensure the actual
// value is an allowed primitiv value by using reflection to convert
// value and each PossibleValue to a comparable primitiv if possible.
// In case of complex value types isAllowedPossibleValue uses
// reflect.DeepEqual as a fallback.
func isAllowedPossibleValue(opt *Option, value interface{}) error {
	if opt.PossibleValues == nil {
		return nil
	}

	for _, val := range opt.PossibleValues {
		compareAgainst := val.Value
		valueType := reflect.TypeOf(value)

		// loading int's from the configuration JSON does not preserve the correct type
		// as we get float64 instead. Make sure to convert them before.
		if reflect.TypeOf(val.Value).ConvertibleTo(valueType) {
			compareAgainst = reflect.ValueOf(val.Value).Convert(valueType).Interface()
		}
		if compareAgainst == value {
			return nil
		}

		if reflect.DeepEqual(val.Value, value) {
			return nil
		}
	}

	return NewCodedValidationError(CodeNotAllowed, nil, "value is not allowed")
}

// migrateValue runs all value migrations.
func migrateValue(option *Option, value any) any {
	for _, migration := range option.Migrations {
		newValue := migration(option, value)
		if !reflect.DeepEqual(newValue, value) {
			log.Debugf("config: migrated %s value from %v to %v", option.Key, value, newValue)
		}
		value = newValue
	}
	return value
}

// validateValue ensures that value matches the expected type of option.
// It does not create a copy of the value!
func validateValue(option *Option, value interface{}) (*valueCache, *ValidationError) {
	return validateValueWithOptions(option, value, true)
}

// validateValueWithoutValidationFunc validates the type (and the allowed
// possible values) of the given value, but does not call option.ValidationFunc.
//
// It is used for values that were produced by a startup repair and have already
// been checked by their owner, where calling ValidationFunc again could touch a
// network share and block the service start. It does not create a copy of the
// value either.
func validateValueWithoutValidationFunc(option *Option, value interface{}) (*valueCache, *ValidationError) {
	return validateValueWithOptions(option, value, false)
}

// validateValueWithOptions implements the value validation. The
// runValidationFunc flag controls whether the additional ValidationFunc of the
// option is called.
func validateValueWithOptions(option *Option, value interface{}, runValidationFunc bool) (*valueCache, *ValidationError) { //nolint:gocyclo
	if option.OptType != OptTypeStringArray {
		if err := isAllowedPossibleValue(option, value); err != nil {
			return nil, newValidationError(option, err)
		}
	}

	var validated *valueCache
	switch v := value.(type) {
	case string:
		if option.OptType != OptTypeString {
			return nil, invalid(option, "expected type %s, got type %T", getTypeName(option.OptType), v)
		}
		if option.compiledRegex != nil {
			if !option.compiledRegex.MatchString(v) {
				return nil, invalidCoded(option, CodeInvalidFormat, nil, "did not match validation regex")
			}
		}
		validated = &valueCache{stringVal: v}
	case []interface{}:
		vConverted := make([]string, len(v))
		for pos, entry := range v {
			s, ok := entry.(string)
			if !ok {
				return nil, invalidCoded(option, CodeInvalidFormat,
					map[string]string{ParamEntry: strconv.Itoa(pos + 1)},
					"entry #%d is not a string", pos+1)
			}
			vConverted[pos] = s
		}
		// Call validation function again with converted value.
		var vErr *ValidationError
		validated, vErr = validateValueWithOptions(option, vConverted, runValidationFunc)
		if vErr != nil {
			return nil, vErr
		}
	case []string:
		if option.OptType != OptTypeStringArray {
			return nil, invalid(option, "expected type %s, got type %T", getTypeName(option.OptType), v)
		}
		if option.compiledRegex != nil {
			for pos, entry := range v {
				if !option.compiledRegex.MatchString(entry) {
					return nil, invalidCoded(option, CodeInvalidFormat,
						map[string]string{ParamEntry: strconv.Itoa(pos + 1)},
						"entry #%d did not match validation regex", pos+1)
				}

				if err := isAllowedPossibleValue(option, entry); err != nil {
					return nil, invalidCoded(option, CodeNotAllowed,
						map[string]string{ParamEntry: strconv.Itoa(pos + 1)},
						"entry #%d is not allowed", pos+1)
				}
			}
		}
		validated = &valueCache{stringArrayVal: v}
	case int, int8, int16, int32, int64, uint, uint8, uint16, uint32, float32, float64:
		// uint64 is omitted, as it does not fit in a int64
		if option.OptType != OptTypeInt {
			return nil, invalid(option, "expected type %s, got type %T", getTypeName(option.OptType), v)
		}
		if option.compiledRegex != nil {
			// we need to use %v here so we handle float and int correctly.
			if !option.compiledRegex.MatchString(fmt.Sprintf("%v", v)) {
				return nil, invalidCoded(option, CodeInvalidFormat, nil, "did not match validation regex")
			}
		}
		switch v := value.(type) {
		case int:
			validated = &valueCache{intVal: int64(v)}
		case int8:
			validated = &valueCache{intVal: int64(v)}
		case int16:
			validated = &valueCache{intVal: int64(v)}
		case int32:
			validated = &valueCache{intVal: int64(v)}
		case int64:
			validated = &valueCache{intVal: v}
		case uint:
			validated = &valueCache{intVal: int64(v)}
		case uint8:
			validated = &valueCache{intVal: int64(v)}
		case uint16:
			validated = &valueCache{intVal: int64(v)}
		case uint32:
			validated = &valueCache{intVal: int64(v)}
		case float32:
			// convert if float has no decimals
			if math.Remainder(float64(v), 1) == 0 {
				validated = &valueCache{intVal: int64(v)}
			} else {
				return nil, invalid(option, "failed to convert float32 to int64")
			}
		case float64:
			// convert if float has no decimals
			if math.Remainder(v, 1) == 0 {
				validated = &valueCache{intVal: int64(v)}
			} else {
				return nil, invalid(option, "failed to convert float64 to int64")
			}
		default:
			return nil, invalid(option, "internal error")
		}
	case bool:
		if option.OptType != OptTypeBool {
			return nil, invalid(option, "expected type %s, got type %T", getTypeName(option.OptType), v)
		}
		validated = &valueCache{boolVal: v}
	default:
		return nil, invalid(option, "invalid option value type: %T", value)
	}

	// Check if there is an additional function to validate the value.
	if runValidationFunc && option.ValidationFunc != nil {
		var err error
		switch option.OptType {
		case optTypeAny:
			err = errors.New("internal error")
		case OptTypeString:
			err = option.ValidationFunc(validated.stringVal)
		case OptTypeStringArray:
			err = option.ValidationFunc(validated.stringArrayVal)
		case OptTypeInt:
			err = option.ValidationFunc(validated.intVal)
		case OptTypeBool:
			err = option.ValidationFunc(validated.boolVal)
		}
		if err != nil {
			return nil, newValidationError(option, err)
		}
	}

	return validated, nil
}

// ValidationError error holds details about a config option value validation error.
type ValidationError struct {
	Option *Option
	Err    error

	// Code is the stable, machine readable code of the error class, for example
	// "not-exists". It is empty if the validation function did not provide one,
	// see CodedValidationError.
	Code ValidationErrorCode `json:"code,omitempty"`

	// Params are the parameters of the code, for example the rejected path.
	Params map[string]string `json:"params,omitempty"`
}

// Error returns the formatted error.
//
// The message starts with the human readable reason and ends with the code tag
// of the error, if it has a code (see EncodeValidationCodeTag). Clients that
// only know the message keep working, clients that know the tag cut it off and
// translate the code instead of showing the English text.
func (ve *ValidationError) Error() string {
	return fmt.Sprintf("validation of %s failed: %s", ve.Option.Key, ve.Err) +
		EncodeValidationCodeTag(ve.Code, ve.Params)
}

// ValidationCode returns the machine readable code of the error class, so that
// a ValidationError can be used wherever a ValidationCoder is expected.
func (ve *ValidationError) ValidationCode() ValidationErrorCode {
	return ve.Code
}

// ValidationParams returns the parameters of the code.
func (ve *ValidationError) ValidationParams() map[string]string {
	return copyValidationParams(ve.Params)
}

// newValidationError wraps the error of a validation function and copies the
// machine readable code of the error, if the validation function provided one.
func newValidationError(option *Option, err error) *ValidationError {
	validationError := &ValidationError{
		Option: option.copyOrNil(),
		Err:    err,
	}

	if code, params, ok := ExtractValidationCode(err); ok {
		validationError.Code = code
		validationError.Params = params
	}

	return validationError
}

// Unwrap returns the wrapped error.
func (ve *ValidationError) Unwrap() error {
	return ve.Err
}

func invalid(option *Option, format string, a ...interface{}) *ValidationError {
	return invalidCoded(option, "", nil, format, a...)
}

// invalidCoded returns a validation error that carries the machine readable
// code of the error class on top of the formatted message. The message itself
// stays the same as it was before the code was introduced.
func invalidCoded(option *Option, code ValidationErrorCode, params map[string]string, format string, a ...interface{}) *ValidationError {
	return &ValidationError{
		Option: option.copyOrNil(),
		Err:    NewCodedValidationError(code, params, format, a...),
		Code:   code,
		Params: copyValidationParams(params),
	}
}
