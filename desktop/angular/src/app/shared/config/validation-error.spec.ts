import {
  CORE_VALIDATION_ERROR_CODES,
  CoreValidationErrorCode,
  coreValidationErrorKey,
  hasRequiredCoreParams,
  parseValidationError,
  stripValidationCodeTag,
  translateCoreValidationCode,
  translateValidationError,
  unquoteGoString,
} from './validation-error';

/**
 * Stand-in for ngx-translate: returns the key itself for unknown keys, exactly
 * like the real service, and interpolates the parameters of a known key.
 */
class FakeTranslate {
  readonly dict: Record<string, string> = {};

  readonly calls: Array<{ key: string; params?: Record<string, unknown> }> = [];

  instant(key: string, params?: Record<string, unknown>): string {
    this.calls.push({ key, params });

    const template = this.dict[key];
    if (template === undefined) {
      return key;
    }

    return template.replace(
      /\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g,
      (_match, name: string) => String(params?.[name] ?? ''),
    );
  }
}

/** Builds the message that the core sends for a validation error. */
function coreMessage(text: string, tag: string): string {
  return text + ' [code=' + tag + ']';
}

describe('validation-error', () => {
  describe('parseValidationError', () => {
    it('splits the code tag off the message', () => {
      // the text of the core is written with %q, so it contains doubled
      // separators, while the parameter of the tag is written bare
      const parsed = parseValidationError(coreMessage(
        'validation of filter/excludePaths failed: entry #2 ("C:\\\\Gone"): folder does not exist',
        'not-exists entry=2 path=C:\\Gone',
      ));

      expect(parsed.code).toBe('not-exists');
      expect(parsed.message)
        .toBe('validation of filter/excludePaths failed: entry #2 ("C:\\\\Gone"): folder does not exist');
      expect(parsed.params).toEqual({ entry: '2', path: 'C:\\Gone' });
      expect(parsed.path).toBe('C:\\Gone');
      expect(parsed.entry).toBe(2);
      expect(parsed.limit).toBeUndefined();
    });

    it('reads a quoted parameter with spaces', () => {
      const parsed = parseValidationError(coreMessage(
        'validation of filter/excludePaths failed',
        'not-exists path="C:\\\\Program Files"',
      ));

      expect(parsed.params['path']).toBe('C:\\Program Files');
      expect(parsed.path).toBe('C:\\Program Files');
    });

    it('keeps the quotes of a path that is quoted twice', () => {
      // The core quotes the path with %q, so a quote inside the path arrives as
      // \" and a separator as \\. decodeCodeTagValue undoes that already, so a
      // second unquote would strip the quotes that belong to the path itself.
      const tag = String.raw`not-exists path="\"C:\\Games\""`;
      const parsed = parseValidationError(coreMessage('validation of filter/excludePaths failed', tag));

      expect(parsed.params['path']).toBe('"C:\\Games"');
      expect(parsed.path).toBe('"C:\\Games"');
    });

    it('reads the limit of a limit error', () => {
      const parsed = parseValidationError(coreMessage('too many folders', 'too-many limit=64'));

      expect(parsed.code).toBe('too-many');
      expect(parsed.limit).toBe(64);
      expect(parsed.entry).toBeUndefined();
    });

    it('returns a message without a tag unchanged', () => {
      const parsed = parseValidationError('folder does not exist');

      expect(parsed).toEqual({ message: 'folder does not exist', params: {} });
    });

    it('keeps a tag that is not at the end of the message', () => {
      const text = 'folder does not exist [code=not-exists] and more';
      expect(parseValidationError(text).message).toBe(text);
    });

    it('keeps a malformed tag in the message instead of cutting it off', () => {
      const empty = 'core is busy [code=]';
      const broken = 'core is busy [code=not-exists entry]';

      expect(parseValidationError(empty).message).toBe(empty);
      expect(parseValidationError(empty).code).toBeUndefined();
      expect(parseValidationError(broken).message).toBe(broken);
      expect(parseValidationError(broken).code).toBeUndefined();
    });

    it('strips a code that this ui does not know', () => {
      const parsed = parseValidationError(coreMessage('core is busy', 'from-the-future path=C:\\X'));

      // the tag is still removed, only the code is not used for a translation
      expect(parsed.message).toBe('core is busy');
      expect(parsed.code).toBeUndefined();
      expect(parsed.params).toEqual({ path: 'C:\\X' });
    });

    it('accepts an error object and empty values', () => {
      expect(parseValidationError(new Error(coreMessage('core is busy', 'empty'))).code).toBe('empty');
      expect(parseValidationError(null)).toEqual({ message: '', params: {} });
      expect(parseValidationError(undefined)).toEqual({ message: '', params: {} });
    });

    it('ignores an entry that is not a number', () => {
      const parsed = parseValidationError(coreMessage('core is busy', 'not-exists entry=first'));

      expect(parsed.entry).toBeUndefined();
      expect(parsed.params['entry']).toBe('first');
    });
  });

  describe('stripValidationCodeTag', () => {
    it('removes the tag from the message', () => {
      expect(stripValidationCodeTag(coreMessage('core is busy', 'empty'))).toBe('core is busy');
      expect(stripValidationCodeTag('core is busy')).toBe('core is busy');
      expect(stripValidationCodeTag(null)).toBe('');
    });
  });

  describe('unquoteGoString', () => {
    it('undoes the quoting of the core', () => {
      expect(unquoteGoString('"C:\\\\Games"')).toBe('C:\\Games');
      expect(unquoteGoString('"a\\tb"')).toBe('a\tb');
      expect(unquoteGoString('"\\x41"')).toBe('A');
    });

    it('returns bare values unchanged', () => {
      expect(unquoteGoString('C:\\Games')).toBe('C:\\Games');
      expect(unquoteGoString('')).toBe('');
      expect(unquoteGoString('"')).toBe('"');
    });

    it('supports all escapes of strconv.Unquote', () => {
      expect(unquoteGoString('"\\a"')).toBe('\x07');
      expect(unquoteGoString('"\\b"')).toBe('\b');
      expect(unquoteGoString('"\\f"')).toBe('\f');
      expect(unquoteGoString('"\\v"')).toBe('\v');
      expect(unquoteGoString('"\\x41"')).toBe('A');
      expect(unquoteGoString('"\\u00e9"')).toBe('é');
      // a code point above the BMP is written with an upper case U
      expect(unquoteGoString('"\\U000e0001"')).toBe('\u{e0001}');
    });

    it('keeps the backslash of an escape that Go does not know', () => {
      // "\z" is not an escape of Go: dropping the backslash changes the path
      expect(unquoteGoString('"a\\zb"')).toBe('a\\zb');
      expect(unquoteGoString('"C:\\Games\\z"')).toBe('C:\\Games\\z');
      // an incomplete hex escape must not become a NUL character
      expect(unquoteGoString('"\\xZZ"')).toBe('\\xZZ');
    });
  });

  describe('translateCoreValidationCode', () => {
    it('translates a code with its parameters', () => {
      const translate = new FakeTranslate();
      translate.dict['config.errors.not-exists'] = 'The folder {{path}} does not exist.';

      const text = translateCoreValidationCode(translate, 'not-exists', { path: 'C:\\Gone', entry: 2 });

      expect(text).toBe('The folder C:\\Gone does not exist.');
      expect(translate.calls[0].params).toEqual({ path: 'C:\\Gone', entry: 2 });
    });

    it('does not translate a code without the parameter it needs', () => {
      const translate = new FakeTranslate();
      translate.dict['config.errors.not-exists'] = 'The folder {{path}} does not exist.';

      // "{{path}}" must never reach the user
      expect(translateCoreValidationCode(translate, 'not-exists', {})).toBe('');
      expect(translateCoreValidationCode(translate, 'not-exists', null)).toBe('');
    });

    it('translates a code that needs no parameter', () => {
      const translate = new FakeTranslate();
      translate.dict['config.errors.empty'] = 'The path is empty.';

      expect(translateCoreValidationCode(translate, 'empty')).toBe('The path is empty.');
    });

    it('returns an empty string for unknown codes and missing translations', () => {
      const translate = new FakeTranslate();

      expect(translateCoreValidationCode(translate, 'from-the-future')).toBe('');
      expect(translateCoreValidationCode(translate, null)).toBe('');
      expect(translateCoreValidationCode(translate, 'empty')).toBe('');
    });
  });

  describe('translateValidationError', () => {
    it('translates the code of the message', () => {
      const translate = new FakeTranslate();
      translate.dict['config.errors.not-dir'] = '{{path}} is a file, not a folder.';

      const message = coreMessage('is a file', 'not-dir path=C:\\a.exe');
      expect(translateValidationError(translate, message)).toBe('C:\\a.exe is a file, not a folder.');
    });

    it('falls back to the message without the tag', () => {
      const translate = new FakeTranslate();

      expect(translateValidationError(translate, coreMessage('core is busy', 'from-the-future')))
        .toBe('core is busy');
      expect(translateValidationError(translate, 'core is busy')).toBe('core is busy');
    });

    it('uses the fallback key when the code can not be translated', () => {
      const translate = new FakeTranslate();
      translate.dict['folderExclusions.addFailed'] = 'Failed to add the folder';

      const message = coreMessage('core is busy', 'from-the-future');
      expect(translateValidationError(translate, message, 'folderExclusions.addFailed'))
        .toBe('Failed to add the folder');

      // a missing translation of the fallback key is not shown as the message
      const empty = new FakeTranslate();
      expect(translateValidationError(empty, 'core is busy', 'folderExclusions.addFailed'))
        .toBe('core is busy');
    });
  });

  describe('hasRequiredCoreParams', () => {
    it('knows which parameters a code needs', () => {
      expect(hasRequiredCoreParams('not-exists', { path: 'C:\\a' })).toBeTrue();
      expect(hasRequiredCoreParams('not-exists', {})).toBeFalse();
      expect(hasRequiredCoreParams('too-many', { limit: 64 })).toBeTrue();
      expect(hasRequiredCoreParams('too-many', { path: 'C:\\a' })).toBeFalse();
      expect(hasRequiredCoreParams('empty')).toBeTrue();
      expect(hasRequiredCoreParams('invalid-format')).toBeTrue();
      expect(hasRequiredCoreParams('not-allowed', {})).toBeTrue();
    });
  });

  describe('codes', () => {
    it('has one translation key per code', () => {
      expect(CORE_VALIDATION_ERROR_CODES.length).toBe(12);

      const keys = CORE_VALIDATION_ERROR_CODES.map(code => coreValidationErrorKey(code));
      expect(new Set(keys).size).toBe(CORE_VALIDATION_ERROR_CODES.length);
      expect(keys).toContain('config.errors.not-absolute');
      expect(keys).toContain('config.errors.empty');
      expect(keys).toContain('config.errors.invalid-format');
      expect(keys).toContain('config.errors.not-allowed');
    });

    it('translates a value that fails the format or the value list of the option', () => {
      const translate = new FakeTranslate();
      translate.dict['config.errors.invalid-format'] = 'The value does not match the required format.';
      translate.dict['config.errors.not-allowed'] = 'This value is not allowed.';

      // neither code needs a parameter, so no "{{entry}}" ever reaches the user
      expect(hasRequiredCoreParams('invalid-format')).toBeTrue();
      expect(hasRequiredCoreParams('not-allowed', {})).toBeTrue();
      expect(hasRequiredCoreParams('invalid-format', { entry: 2 })).toBeTrue();

      expect(translateCoreValidationCode(translate, 'invalid-format'))
        .toBe('The value does not match the required format.');
      expect(translateCoreValidationCode(translate, 'not-allowed', { entry: 3 }))
        .toBe('This value is not allowed.');
    });

    it('keeps the message readable when a new code has no translation yet', () => {
      const translate = new FakeTranslate();
      const message = coreMessage('value is not allowed', 'not-allowed');

      expect(translateCoreValidationCode(translate, 'not-allowed')).toBe('');
      expect(translateValidationError(translate, message)).toBe('value is not allowed');
    });

    it('stays in sync with the parameters of the codes', () => {
      const needsPath: CoreValidationErrorCode[] = [
        'not-absolute',
        'is-root',
        'not-exists',
        'not-dir',
        'cannot-access',
        'duplicate',
      ];
      const needsLimit: CoreValidationErrorCode[] = ['too-long', 'too-many'];

      for (const code of needsPath) {
        expect(hasRequiredCoreParams(code, { path: 'C:\\a' })).withContext(code).toBeTrue();
      }

      for (const code of needsLimit) {
        expect(hasRequiredCoreParams(code, { limit: 1 })).withContext(code).toBeTrue();
      }
    });
  });
});
