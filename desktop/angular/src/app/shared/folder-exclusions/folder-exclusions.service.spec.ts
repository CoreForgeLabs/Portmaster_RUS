import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { ConfigService } from '@safing/portmaster-api';
import { BehaviorSubject, EMPTY, Observable, Subject, of, throwError } from 'rxjs';
import {
  FolderExclusionsService,
  dedupePaths,
  directoryOfPath,
  errorMessage,
  isAbsolutePath,
  isRootPath,
  normalizeExclusionPath,
  parseCorePathsError,
  toExclusionPath,
} from './folder-exclusions.service';
import {
  FOLDER_EXCLUSIONS_SETTING_KEY,
  FolderExclusionError,
  MAX_EXCLUDE_PATHS,
} from './folder-exclusions.types';

/**
 * Replaces ConfigService: it emulates the "filter/excludePaths" option of the
 * core, including the echo the watcher sends after a successful save.
 * No HTTP or websocket traffic happens here.
 */
class FakeConfigService {
  /** The value the "core" currently reports. */
  readonly paths$ = new BehaviorSubject<string[]>([]);

  /** Used instead of {@link paths$} to emulate a core that never answers. */
  readonly silent$ = new Subject<string[]>();

  /** If true the option watcher reports nothing at all. */
  silent = false;

  /** If set, every save fails with this error. */
  saveError: unknown = null;

  /** All values that were written through the options API. */
  readonly saved: Array<{ key: string; value: string[] }> = [];

  readonly watchedKeys: string[] = [];

  readonly watch = jasmine.createSpy('watch').and.callFake((key: string): Observable<string[]> => {
    this.watchedKeys.push(key);

    if (key !== FOLDER_EXCLUSIONS_SETTING_KEY) {
      return EMPTY;
    }

    return this.silent ? this.silent$.asObservable() : this.paths$.asObservable();
  });

  readonly save = jasmine.createSpy('save').and.callFake((key: string, value: string[]) => {
    this.saved.push({ key, value: [...value] });

    if (this.saveError !== null) {
      return throwError(() => this.saveError);
    }

    // the core reports the new value back through the watcher
    this.paths$.next([...value]);

    return of(undefined);
  });
}

/** Awaits the promise and returns the error it rejected with. */
async function captureError(promise: Promise<unknown>): Promise<FolderExclusionError> {
  try {
    await promise;
  } catch (err) {
    return err as FolderExclusionError;
  }

  throw new Error('expected the promise to reject');
}

describe('folder exclusions helpers', () => {
  describe('isRootPath', () => {
    it('detects windows drive roots', () => {
      expect(isRootPath('C:')).toBeTrue();
      expect(isRootPath('c:')).toBeTrue();
      expect(isRootPath('  C:  ')).toBeTrue();
      expect(isRootPath('\\\\?\\C:')).toBeTrue();
    });

    it('detects unix and unc roots', () => {
      expect(isRootPath('/')).toBeTrue();
      expect(isRootPath('\\\\')).toBeTrue();
      expect(isRootPath('\\\\server\\share')).toBeTrue();
      expect(isRootPath('\\\\?\\UNC\\server\\share')).toBeTrue();
    });

    it('does not treat a folder below a root as root', () => {
      expect(isRootPath('C:\\Users')).toBeFalse();
      expect(isRootPath('/home/user')).toBeFalse();
      expect(isRootPath('\\\\server\\share\\folder')).toBeFalse();
      expect(isRootPath('')).toBeFalse();
    });
  });

  describe('isAbsolutePath', () => {
    it('accepts the forms the core understands', () => {
      expect(isAbsolutePath('C:\\Users')).toBeTrue();
      expect(isAbsolutePath('D:/Games')).toBeTrue();
      expect(isAbsolutePath('/home/user')).toBeTrue();
      expect(isAbsolutePath('/')).toBeTrue();
      expect(isAbsolutePath('\\\\server\\share\\folder')).toBeTrue();
      expect(isAbsolutePath('\\\\?\\C:\\Users')).toBeTrue();
      expect(isAbsolutePath('\\\\?\\UNC\\server\\share\\folder')).toBeTrue();
    });

    it('rejects relative and empty paths', () => {
      expect(isAbsolutePath('')).toBeFalse();
      expect(isAbsolutePath('   ')).toBeFalse();
      expect(isAbsolutePath(null)).toBeFalse();
      expect(isAbsolutePath(undefined)).toBeFalse();
      expect(isAbsolutePath('Games')).toBeFalse();
      expect(isAbsolutePath('.\\Games')).toBeFalse();
      expect(isAbsolutePath('C:Games')).toBeFalse();
    });
  });

  describe('normalizeExclusionPath', () => {
    it('trims whitespace and trailing separators', () => {
      expect(normalizeExclusionPath('  C:\\Games  ')).toBe('C:\\Games');
      expect(normalizeExclusionPath('C:\\Games\\\\')).toBe('C:\\Games');
      expect(normalizeExclusionPath('C:\\Games/')).toBe('C:\\Games');
      expect(normalizeExclusionPath('/home/user///')).toBe('/home/user');
    });

    it('keeps the roots intact', () => {
      expect(normalizeExclusionPath('/')).toBe('/');
      // a longer run of separators is reduced to a single one: the result is
      // still a root, which is exactly what the core rejects
      expect(normalizeExclusionPath('\\\\')).toBe('\\');
      expect(normalizeExclusionPath('C:')).toBe('C:');
    });

    it('returns an empty string for empty input', () => {
      expect(normalizeExclusionPath('')).toBe('');
      expect(normalizeExclusionPath('   ')).toBe('');
      expect(normalizeExclusionPath(null)).toBe('');
      expect(normalizeExclusionPath(undefined)).toBe('');
    });
  });

  describe('dedupePaths', () => {
    it('normalizes, drops empty entries and removes duplicates case-insensitively', () => {
      expect(dedupePaths([
        '  C:\\Games  ',
        'c:\\games',
        'C:\\Games\\\\',
        '',
        '   ',
        'D:\\Work',
      ])).toEqual(['C:\\Games', 'D:\\Work']);
    });

    it('treats both separators of a windows path as the same folder', () => {
      expect(dedupePaths(['C:\\Games', 'c:/games'])).toEqual(['C:\\Games']);
    });

    it('keeps the first occurrence of a duplicate', () => {
      expect(dedupePaths(['/HOME/user', '/home/user'])).toEqual(['/HOME/user']);
    });

    it('handles empty and nullish input', () => {
      expect(dedupePaths([])).toEqual([]);
      expect(dedupePaths(null)).toEqual([]);
      expect(dedupePaths(undefined)).toEqual([]);
    });
  });

  describe('toExclusionPath', () => {
    it('returns the normalized path for regular folders', () => {
      expect(toExclusionPath('  C:\\Games  ')).toBe('C:\\Games');
    });

    it('returns an empty string for roots and empty input', () => {
      expect(toExclusionPath('C:')).toBe('');
      expect(toExclusionPath('C:\\')).toBe('');
      expect(toExclusionPath('/')).toBe('');
      expect(toExclusionPath('')).toBe('');
      expect(toExclusionPath(null)).toBe('');
    });
  });

  describe('parseCorePathsError', () => {
    it('reads the entry number and the path of a missing folder', () => {
      // %q doubles the separators of a windows path, the ui must not show that
      const parsed = parseCorePathsError('entry #2 ("C:\\\\Games"): folder does not exist');

      expect(parsed).toEqual({ code: 'unavailablePath', entry: 2, path: 'C:\\Games' });
    });

    it('reads a folder that can not be accessed', () => {
      const parsed = parseCorePathsError(
        'validation failed: entry #1 ("D:\\\\Locked"): cannot access folder: permission denied',
      );

      expect(parsed).toEqual({ code: 'unavailablePath', entry: 1, path: 'D:\\Locked' });
    });

    it('recognizes a rejected root', () => {
      const parsed = parseCorePathsError(
        'entry #3 ("C:\\\\"): filesystem roots cannot be excluded, please use a directory instead',
      );

      expect(parsed).toEqual({ code: 'rootPath', entry: 3, path: 'C:\\' });
    });

    it('recognizes the entry limit', () => {
      expect(parseCorePathsError('too many folders: at most 64 folders may be excluded'))
        .toEqual({ code: 'tooMany' });
    });

    it('reads the code that the core appends to the message', () => {
      // the code is the api contract: the ui must not depend on the english text
      const parsed = parseCorePathsError(
        'validation of filter/excludePaths failed: entry #2 ("C:\\\\Gone"): folder does not exist '
        + '[code=not-exists entry=2 path=C:\\Gone]',
      );

      expect(parsed).toEqual({
        code: 'unavailablePath',
        entry: 2,
        path: 'C:\\Gone',
        coreCode: 'not-exists',
      });
    });

    it('reads the limit that the core reports with a limit error', () => {
      const parsed = parseCorePathsError(
        'validation of filter/excludePaths failed: too many folders: at most 64 folders may be excluded '
        + '[code=too-many limit=64]',
      );

      expect(parsed).toEqual({ code: 'tooMany', coreCode: 'too-many', limit: 64 });
    });

    it('keeps a code that has no own reason of the service', () => {
      const parsed = parseCorePathsError(
        'validation of filter/excludePaths failed: path is too long '
        + '[code=too-long entry=1 path=C:\\Games limit=128]',
      );

      expect(parsed).toEqual({
        code: 'saveFailed',
        entry: 1,
        path: 'C:\\Games',
        coreCode: 'too-long',
        limit: 128,
      });
    });

    it('prefers the code over a text that it could misread', () => {
      // the english text says "not a folder", the code says the opposite: the
      // code is the contract, so it wins
      const parsed = parseCorePathsError(
        'validation of filter/excludePaths failed: entry #1 ("C:\\\\Games"): not a folder '
        + '[code=duplicate path=C:\\Games]',
      );

      expect(parsed).toEqual({ code: 'duplicate', path: 'C:\\Games', coreCode: 'duplicate' });
    });

    it('returns null for texts that are not a known validation error', () => {
      expect(parseCorePathsError('core is not reachable')).toBeNull();
      expect(parseCorePathsError('')).toBeNull();
      expect(parseCorePathsError(null)).toBeNull();
      expect(parseCorePathsError('entry #1 ("C:\\\\Games"): something else')).toBeNull();
    });
  });


  describe('directoryOfPath', () => {
    it('returns the folder of a binary', () => {
      expect(directoryOfPath('C:/Program Files/App/app.exe')).toBe('C:/Program Files/App');
      expect(directoryOfPath('C:\\Program Files\\App\\app.exe')).toBe('C:\\Program Files\\App');
      expect(directoryOfPath('/usr/bin/app')).toBe('/usr/bin');
    });

    it('returns an empty string if there is no usable folder', () => {
      expect(directoryOfPath('')).toBe('');
      expect(directoryOfPath(null)).toBe('');
      expect(directoryOfPath('app.exe')).toBe('');
      expect(directoryOfPath('/app')).toBe('');
    });
  });

  describe('errorMessage', () => {
    it('prints errors, strings and unknown values', () => {
      expect(errorMessage(new Error('boom'))).toBe('boom');
      expect(errorMessage('boom')).toBe('boom');
      expect(errorMessage(42)).toBe('42');
    });
  });
});

describe('FolderExclusionsService', () => {
  let fake: FakeConfigService;
  let service: FolderExclusionsService;

  /** Emulates the core reporting a new value of the option. */
  function setPaths(paths: string[]): void {
    fake.paths$.next([...paths]);
  }

  beforeEach(() => {
    fake = new FakeConfigService();

    TestBed.configureTestingModule({
      providers: [{ provide: ConfigService, useValue: fake }],
    });

    service = TestBed.inject(FolderExclusionsService);
  });

  it('watches the "filter/excludePaths" option', () => {
    expect(fake.watchedKeys).toContain(FOLDER_EXCLUSIONS_SETTING_KEY);
  });

  it('emits the current value of the option without duplicates', () => {
    setPaths(['C:\\Games\\\\', '  C:\\Games  ', 'D:\\Work']);

    let emitted: string[] | undefined;
    const subscription = service.paths$.subscribe(paths => (emitted = paths));

    expect(emitted).toEqual(['C:\\Games', 'D:\\Work']);
    subscription.unsubscribe();
  });

  describe('add', () => {
    it('appends the folder and saves it through the options API', async () => {
      setPaths(['D:\\Games']);

      await service.add('C:\\Program Files\\App');

      expect(fake.saved.length).toBe(1);
      expect(fake.saved[0].key).toBe(FOLDER_EXCLUSIONS_SETTING_KEY);
      expect(fake.saved[0].value).toEqual(['D:\\Games', 'C:\\Program Files\\App']);
    });

    it('normalizes the path before saving it', async () => {
      await service.add('  C:\\Games\\\\  ');

      expect(fake.saved[0].value).toEqual(['C:\\Games']);
    });

    it('accepts unix and unc paths', async () => {
      await service.add('/home/user');
      await service.add('\\\\server\\share\\folder');

      expect(fake.saved[fake.saved.length - 1].value).toEqual([
        '/home/user',
        '\\\\server\\share\\folder',
      ]);
    });

    it('rejects an empty path without saving', async () => {
      const error = await captureError(service.add('   '));

      expect(FolderExclusionError.is(error)).toBeTrue();
      expect(error.code).toBe('emptyPath');
      expect(fake.saved.length).toBe(0);
    });

    it('rejects a relative path without saving', async () => {
      const error = await captureError(service.add('Games'));

      expect(error.code).toBe('notAbsolute');
      expect(fake.saved.length).toBe(0);
    });

    it('rejects a drive root without saving', async () => {
      const error = await captureError(service.add('C:\\'));

      expect(error.code).toBe('rootPath');
      expect(fake.saved.length).toBe(0);
    });

    it('rejects the unix root without saving', async () => {
      const error = await captureError(service.add('/'));

      expect(error.code).toBe('rootPath');
      expect(fake.saved.length).toBe(0);
    });

    it('rejects a duplicate case-insensitively', async () => {
      setPaths(['C:\\Games']);

      const error = await captureError(service.add('c:\\games\\'));

      expect(error.code).toBe('duplicate');
      expect(fake.saved.length).toBe(0);
    });

    it('serializes parallel writes so that no path is lost', async () => {
      await Promise.all([service.add('C:\\A'), service.add('C:\\B')]);

      expect(fake.saved.length).toBe(2);
      expect(fake.saved[0].value).toEqual(['C:\\A']);
      expect(fake.saved[1].value).toEqual(['C:\\A', 'C:\\B']);
    });

    it('reports a failed save as "saveFailed"', async () => {
      fake.saveError = new Error('core is not reachable');

      const error = await captureError(service.add('C:\\Games'));

      expect(error.code).toBe('saveFailed');
      expect(error.message).toContain('core is not reachable');
    });

    it('keeps working after a failed save', async () => {
      fake.saveError = new Error('core is not reachable');
      await captureError(service.add('C:\\A'));

      fake.saveError = null;
      await service.add('C:\\B');

      // the value of the failed write is not part of the current list
      expect(fake.saved[fake.saved.length - 1].value).toEqual(['C:\\B']);
    });
  });

    it('rejects the folder that exceeds the limit of the core', async () => {
      const full = Array.from({ length: MAX_EXCLUDE_PATHS }, (_, i) => 'C:\\Folder' + i);
      setPaths(full);

      const error = await captureError(service.add('C:\\OneTooMany'));

      expect(error.code).toBe('tooMany');
      expect(fake.saved.length).toBe(0);
    });

    it('accepts the last folder that still fits into the limit', async () => {
      const almostFull = Array.from({ length: MAX_EXCLUDE_PATHS - 1 }, (_, i) => 'C:\\Folder' + i);
      setPaths(almostFull);

      await service.add('C:\\Last');

      expect(fake.saved[0].value.length).toBe(MAX_EXCLUDE_PATHS);
    });

    it('explains a rejected entry of the save with the entry number and the path', async () => {
      // the core validates the whole list again, so a folder that vanished
      // after it was excluded makes the save fail with the entry that is wrong
      fake.saveError = new Error(
        'failed to save "filter/excludePaths": entry #2 ("C:\\\\Gone"): folder does not exist',
      );

      const error = await captureError(service.add('C:\\Games'));

      expect(error.code).toBe('unavailablePath');
      expect(error.entry).toBe(2);
      expect(error.path).toBe('C:\\Gone');
    });

    it('reports the entry limit of the core as "tooMany"', async () => {
      fake.saveError = new Error('too many folders: at most 64 folders may be excluded');

      const error = await captureError(service.add('C:\\Games'));

      expect(error.code).toBe('tooMany');
    });


    it('explains a rejected entry of the save with the code of the core', async () => {
      // the code travels as a tag at the end of the message of the core
      fake.saveError = new Error(
        'failed to save "filter/excludePaths": entry #2 ("C:\\\\Gone"): folder does not exist '
        + '[code=not-exists entry=2 path=C:\\Gone]',
      );

      const error = await captureError(service.add('C:\\Games'));

      expect(error.code).toBe('unavailablePath');
      expect(error.coreCode).toBe('not-exists');
      expect(error.entry).toBe(2);
      expect(error.path).toBe('C:\\Gone');
      // the tag is not part of the text that the user could see
      expect(error.message).not.toContain('[code=');
    });

    it('keeps the code of the core for a save error without own reason', async () => {
      fake.saveError = new Error(
        'failed to save "filter/excludePaths": path is too long [code=too-long limit=128]',
      );

      const error = await captureError(service.add('C:\\Games'));

      expect(error.code).toBe('saveFailed');
      expect(error.coreCode).toBe('too-long');
      expect(error.limit).toBe(128);
    });

  describe('remove', () => {
    it('removes an existing folder and saves the rest', async () => {
      setPaths(['C:\\A', 'C:\\B']);

      await service.remove('C:\\A');

      expect(fake.saved.length).toBe(1);
      expect(fake.saved[0].key).toBe(FOLDER_EXCLUSIONS_SETTING_KEY);
      expect(fake.saved[0].value).toEqual(['C:\\B']);
    });

    it('compares case-insensitively and ignores the separator style', async () => {
      setPaths(['C:\\Games']);

      // windows accepts both separators, so the two paths denote one folder
      await service.remove('c:/games/');

      expect(fake.saved[0].value).toEqual([]);
    });

    it('does not save when the folder is not excluded', async () => {
      setPaths(['C:\\A']);

      await service.remove('C:\\Unknown');

      expect(fake.saved.length).toBe(0);
    });
  });

  describe('read failures', () => {
    it('reports a timeout of the core as "readFailed"', fakeAsync(() => {
      // the service remembers the value it sees while it is created, so a core
      // that never answers needs a service that never saw a value
      fake.silent = true;
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [{ provide: ConfigService, useValue: fake }],
      });
      service = TestBed.inject(FolderExclusionsService);

      const codes: string[] = [];
      service.add('C:\\Games').catch((err: FolderExclusionError) => {
        codes.push(err.code);
      });

      flushMicrotasks();
      // READ_TIMEOUT_MS is 10s, see folder-exclusions.service.ts
      tick(10001);
      flushMicrotasks();

      expect(codes).toEqual(['readFailed']);
      expect(fake.saved.length).toBe(0);
    }));
  });

  describe('FolderExclusionError', () => {
    it('keeps the code, the path and instanceof', () => {
      const error = new FolderExclusionError('duplicate', 'already there', 'C:\\A');

      expect(error.code).toBe('duplicate');
      expect(error.path).toBe('C:\\A');
      expect(error instanceof FolderExclusionError).toBeTrue();
      expect(error instanceof Error).toBeTrue();
      expect(FolderExclusionError.is(error)).toBeTrue();
      expect(FolderExclusionError.is(new Error('nope'))).toBeFalse();
    });
  });
});
