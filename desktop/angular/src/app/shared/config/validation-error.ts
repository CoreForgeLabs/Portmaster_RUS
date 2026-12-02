/**
 * Machine readable codes of the configuration validation errors of the core.
 *
 * The values are an API contract: they are defined in base/config/errcode.go
 * and must never change, only new codes may be added. The user interface maps
 * a code to the translation key "config.errors.<code>" and never has to parse
 * the English text of the core.
 */
export type CoreValidationErrorCode =
  | 'not-absolute'
  | 'is-root'
  | 'not-exists'
  | 'not-dir'
  | 'cannot-access'
  | 'too-long'
  | 'too-many'
  | 'duplicate'
  | 'invalid-chars'
  | 'empty'
  | 'invalid-format'
  | 'not-allowed';

/** All codes that the user interface knows, in the order of base/config/errcode.go. */
export const CORE_VALIDATION_ERROR_CODES: readonly CoreValidationErrorCode[] = [
  'not-absolute',
  'is-root',
  'not-exists',
  'not-dir',
  'cannot-access',
  'too-long',
  'too-many',
  'duplicate',
  'invalid-chars',
  'empty',
  'invalid-format',
  'not-allowed',
];

/**
 * The parameters that a translated message of a code needs. A code is only
 * translated when its parameters are known, otherwise the original message is
 * shown instead of a text with a visible "{{path}}" placeholder.
 */
const REQUIRED_PARAMS: Record<CoreValidationErrorCode, readonly string[]> = {
  'not-absolute': ['path'],
  'is-root': ['path'],
  'not-exists': ['path'],
  'not-dir': ['path'],
  'cannot-access': ['path'],
  'too-long': ['limit'],
  'too-many': ['limit'],
  'duplicate': ['path'],
  'invalid-chars': [],
  'empty': [],
  // "invalid-format" and "not-allowed" carry no parameters, the core reports
  // the entry index only for list options and never for these two codes.
  'invalid-format': [],
  'not-allowed': [],
};

/**
 * The prefix of the code tag that the core appends to a validation error
 * message, see EncodeValidationCodeTag in base/config/errcode.go.
 *
 * The configuration is saved over the WebSocket API, which transports an error
 * as a plain string and has no field for structured data. The code therefore
 * travels as a tag at the end of the message:
 *
 *   validation of filter/excludePaths failed: entry #2 ("C:\\Gone"): folder does not exist [code=not-exists entry=2 path="C:\\Gone"]
 */
const CODE_TAG_OPEN = ' [code=';
const CODE_TAG_CLOSE = ']';

/** A validation error message that was split into text, code and parameters. */
export interface ParsedValidationError {
  /** The message without the code tag, ready to be shown to the user. */
  message: string;

  /** The code of the error, if the message carried a known one. */
  code?: CoreValidationErrorCode;

  /** The parameters of the code, exactly as the core sent them. */
  params: Record<string, string>;

  /** The rejected path, with the Go quoting of the core undone. */
  path?: string;

  /** The number of the rejected list entry, starting at 1. */
  entry?: number;

  /** The limit that was hit, for example the maximum number of folders. */
  limit?: number;
}

/** The parts of ngx-translate that the helpers in this file use. */
export interface TranslateLike {
  instant(key: string, params?: Record<string, unknown>): string;
}

/** Returns whether the given value is a known validation error code. */
export function isCoreValidationErrorCode(code: string | null | undefined): code is CoreValidationErrorCode {
  return !!code && (CORE_VALIDATION_ERROR_CODES as readonly string[]).includes(code);
}

/** Returns the translation key of the given code. */
export function coreValidationErrorKey(code: CoreValidationErrorCode): string {
  return 'config.errors.' + code;
}

/**
 * Undoes the Go quoting of a value that the core wrote with %q: a windows path
 * arrives with doubled separators (see strconv.Quote).
 */
export function unquoteGoString(raw: string): string {
  if (raw.length < 2 || raw[0] !== '"' || raw[raw.length - 1] !== '"') {
    return raw;
  }

  const inner = raw.slice(1, -1);
  let result = '';

  for (let i = 0; i < inner.length; i++) {
    const char = inner[i];
    if (char !== '\\') {
      result += char;
      continue;
    }

    const next = inner[++i] ?? '';

    // The escapes with a fixed meaning, exactly like strconv.Unquote of Go.
    switch (next) {
      case 'a':
        result += '\x07';
        continue;
      case 'b':
        result += '\b';
        continue;
      case 'f':
        result += '\f';
        continue;
      case 'n':
        result += '\n';
        continue;
      case 'r':
        result += '\r';
        continue;
      case 't':
        result += '\t';
        continue;
      case 'v':
        result += '\v';
        continue;
      case '\\':
        result += '\\';
        continue;
      case '"':
        result += '"';
        continue;
      case 'x': {
        const hex = inner.slice(i + 1, i + 3);
        if (!/^[0-9a-fA-F]{2}$/.test(hex)) {
          // an incomplete or invalid escape must not become a NUL character
          result += '\\x';
          continue;
        }

        result += String.fromCharCode(parseInt(hex, 16));
        i += 2;
        continue;
      }
      case 'u': {
        const hex = inner.slice(i + 1, i + 5);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) {
          result += '\\u';
          continue;
        }

        result += String.fromCharCode(parseInt(hex, 16));
        i += 4;
        continue;
      }
      case 'U': {
        const hex = inner.slice(i + 1, i + 9);
        if (!/^[0-9a-fA-F]{8}$/.test(hex)) {
          result += '\\U';
          continue;
        }

        const codePoint = parseInt(hex, 16);
        result += codePoint > 0xffff
          ? String.fromCodePoint(codePoint)
          : String.fromCharCode(codePoint);
        i += 8;
        continue;
      }
      default:
        // not an escape of Go: the backslash is kept, the character follows as is
        result += '\\' + next;
    }
  }

  return result;
}

/**
 * Splits the inside of a code tag into its tokens. A quoted value may contain
 * spaces and is kept together, exactly like the parser of the core.
 */
function splitCodeTagTokens(inner: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quoted = false;
  let escaped = false;

  for (const char of inner) {
    if (escaped) {
      current += char;
      escaped = false;
      continue;
    }

    if (quoted && char === '\\') {
      current += char;
      escaped = true;
      continue;
    }

    if (char === '"') {
      current += char;
      quoted = !quoted;
      continue;
    }

    if (char === ' ' && !quoted) {
      if (current !== '') {
        tokens.push(current);
        current = '';
      }
      continue;
    }

    current += char;
  }

  if (current !== '') {
    tokens.push(current);
  }

  return tokens;
}

/** Reads a parameter value that the core wrote bare or as a Go quoted string. */
function decodeCodeTagValue(value: string): string {
  return value.startsWith('"') ? unquoteGoString(value) : value;
}

/** Reads a whole number parameter, or undefined if it is not one. */
function decodeNumberParam(value: string | undefined): number | undefined {
  if (value === undefined || !/^\d+$/.test(value)) {
    return undefined;
  }

  return Number(value);
}

/** Returns the plain text of the message of an unknown error value. */
function messageText(message: unknown): string {
  if (typeof message === 'string') {
    return message;
  }

  if (message instanceof Error) {
    return message.message;
  }

  if (message === null || message === undefined) {
    return '';
  }

  return String(message);
}

/**
 * Splits a validation error message into the text that should be shown to the
 * user, the machine readable code and its parameters.
 *
 * A message without a tag, with a malformed tag or with a code that is not
 * known here is returned unchanged: the caller falls back to the message, which
 * is what older cores send.
 */
export function parseValidationError(message: unknown): ParsedValidationError {
  const text = messageText(message);
  const plain: ParsedValidationError = { message: text, params: {} };

  if (!text.endsWith(CODE_TAG_CLOSE)) {
    return plain;
  }

  const start = text.lastIndexOf(CODE_TAG_OPEN);
  if (start < 0) {
    return plain;
  }

  const tokens = splitCodeTagTokens(text.slice(start + CODE_TAG_OPEN.length, text.length - 1));
  if (tokens.length === 0 || tokens[0] === '') {
    return plain;
  }

  const params: Record<string, string> = {};
  for (const token of tokens.slice(1)) {
    const separator = token.indexOf('=');
    if (separator <= 0) {
      // A malformed tag is not cut off: the message stays as it arrived.
      return plain;
    }
    params[token.slice(0, separator)] = decodeCodeTagValue(token.slice(separator + 1));
  }

  const code = tokens[0];

  return {
    message: text.slice(0, start),
    code: isCoreValidationErrorCode(code) ? code : undefined,
    params,
    // the value is already unquoted by decodeCodeTagValue: unquoting it a
    // second time would strip the quotes of a path that has them at its ends
    path: params['path'],
    entry: decodeNumberParam(params['entry']),
    limit: decodeNumberParam(params['limit']),
  };
}

/** Returns the message without the code tag of the core. */
export function stripValidationCodeTag(message: unknown): string {
  return parseValidationError(message).message;
}

/**
 * Returns whether all parameters that the translated message of the code needs
 * are known. Without them the translation would show a visible placeholder, so
 * the caller shows the plain message of the core instead.
 */
export function hasRequiredCoreParams(
  code: CoreValidationErrorCode,
  params?: Record<string, unknown> | null,
): boolean {
  const values = params ?? {};
  return REQUIRED_PARAMS[code].every(name => {
    const value = values[name];
    return value !== undefined && value !== null && value !== '';
  });
}

/**
 * Translates a validation error code.
 *
 * Returns an empty string if the code is unknown, if it needs a parameter that
 * was not sent, or if the dictionary has no translation for it: the caller then
 * falls back to the plain message of the core.
 */
export function translateCoreValidationCode(
  translate: TranslateLike,
  code: string | null | undefined,
  params?: Record<string, unknown> | null,
): string {
  if (!isCoreValidationErrorCode(code) || !hasRequiredCoreParams(code, params)) {
    return '';
  }

  const values: Record<string, unknown> = { ...(params ?? {}) };
  const key = coreValidationErrorKey(code);
  const text = translate.instant(key, values);

  // ngx-translate returns the key itself when the translation is missing.
  return text && text !== key ? text : '';
}

/**
 * Translates the given validation error message of the core.
 *
 * The code of the message is translated if it is known; otherwise the message
 * without the code tag is returned, so the user never sees the tag. If a
 * fallback key is given and the code is not translated, the translation of the
 * fallback key is returned instead of the English text.
 */
export function translateValidationError(
  translate: TranslateLike,
  message: unknown,
  fallbackKey?: string,
): string {
  const parsed = parseValidationError(message);

  const translated = translateCoreValidationCode(translate, parsed.code, parsed.params);
  if (translated !== '') {
    return translated;
  }

  if (fallbackKey) {
    const fallback = translate.instant(fallbackKey);
    if (fallback && fallback !== fallbackKey) {
      return fallback;
    }
  }

  return parsed.message;
}
