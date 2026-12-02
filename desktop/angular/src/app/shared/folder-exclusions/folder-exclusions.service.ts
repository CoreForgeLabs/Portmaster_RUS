import { Injectable, inject } from '@angular/core';
import { ConfigService, StringArraySetting } from '@safing/portmaster-api';
import { Observable, firstValueFrom, map, shareReplay, take, timeout } from 'rxjs';
import {
  FOLDER_EXCLUSIONS_SETTING_KEY,
  MAX_EXCLUDE_PATHS,
  FolderExclusionError,
  FolderExclusionErrorCode,
} from './folder-exclusions.types';
import {
  CoreValidationErrorCode,
  parseValidationError,
  stripValidationCodeTag,
  unquoteGoString,
} from '../config/validation-error';

/**
 * Matches a windows drive root, for example "C:", "C:\" or the long path form
 * "\\?\C:". A trailing separator does not make a root selectable.
 */
const DriveRoot = /^(?:\\\\\?\\)?[a-zA-Z]:[\\/]*$/;

/** Matches the unix root and paths that only consist of separators. */
const UnixRoot = /^[\\/]+$/;

/** Matches the root of a UNC share, for example "\\server\share". */
const UncRoot = /^\\\\[^\\/]+[\\/][^\\/]+[\\/]*$/;

/** Matches the root of a long path UNC share, for example "\\?\UNC\server\share". */
const LongUncRoot = /^\\\\\?\\UNC\\[^\\/]+[\\/][^\\/]+[\\/]*$/i;

/** Matches an absolute windows drive path, for example "C:\Users" or "\\?\C:\Users". */
const DriveAbsolute = /^(?:\\\\\?\\)?[a-zA-Z]:[\\/]/;

/** Matches an absolute UNC path, for example "\\server\share\folder". */
const UncAbsolute = /^\\\\[^\\/]+[\\/][^\\/]+/;

/** Matches an absolute long path UNC path, for example "\\?\UNC\server\share\folder". */
const LongUncAbsolute = /^\\\\\?\\UNC\\[^\\/]+[\\/][^\\/]+/i;

/**
 * The time (in milliseconds) to wait for the core to report the current value
 * of the option. Without it a broken or restarting core would leave the dialog
 * in its loading/busy state forever.
 */
const READ_TIMEOUT_MS = 10_000;

/**
 * Returns true if the path denotes a filesystem root. Roots can not be
 * excluded because that would exclude every program of the system.
 */
export function isRootPath(path: string): boolean {
  const p = path.trim();

  return DriveRoot.test(p) || UnixRoot.test(p) || UncRoot.test(p) || LongUncRoot.test(p);
}

/**
 * Returns true if the given path is absolute, which is what the core requires
 * for every entry of "filter/excludePaths".
 *
 * Recognized forms are "C:\folder", "\\server\share\folder", "/folder",
 * "\\?\C:\folder" and "\\?\UNC\server\share\folder".
 */
export function isAbsolutePath(path: string | null | undefined): boolean {
  const p = (path ?? '').trim();

  if (p === '') {
    return false;
  }

  // unix style absolute path, including the root "/" itself
  if (p.startsWith('/')) {
    return true;
  }

  return DriveAbsolute.test(p) || LongUncAbsolute.test(p) || UncAbsolute.test(p);
}

/**
 * Normalizes a folder path: surrounding whitespace and trailing path
 * separators are removed, everything else is kept as entered by the user.
 */
export function normalizeExclusionPath(path: string | null | undefined): string {
  let p = (path ?? '').trim();

  // keep "/" and "\\" intact, strip everything that is only a trailing separator
  while (p.length > 1 && (p.endsWith('\\') || p.endsWith('/'))) {
    p = p.slice(0, -1);
  }

  return p;
}

/**
 * Normalizes the given paths and removes empty entries as well as duplicates.
 * Paths are compared case-insensitively and the first occurrence wins.
 */
export function dedupePaths(paths: readonly string[] | null | undefined): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const path of paths ?? []) {
    const normalized = normalizeExclusionPath(path);
    if (normalized === '') {
      continue;
    }

    const key = comparisonKey(normalized);
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    result.push(normalized);
  }

  return result;
}

/**
 * Returns the path that can be offered as an exclusion or an empty string if
 * the path is empty or a filesystem root.
 */
export function toExclusionPath(path: string | null | undefined): string {
  const p = normalizeExclusionPath(path);

  if (p === '' || isRootPath(p)) {
    return '';
  }

  return p;
}

/**
 * Returns the folder of the given binary path, for example
 * "C:/Program Files/App/app.exe" becomes "C:/Program Files/App".
 *
 * An empty string is returned if there is no usable folder.
 */
export function directoryOfPath(path: string | null | undefined): string {
  const p = normalizeExclusionPath(path);

  if (p === '') {
    return '';
  }

  const separator = Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/'));
  if (separator <= 0) {
    return '';
  }

  return toExclusionPath(p.slice(0, separator));
}

/**
 * Returns the key that is used to compare two exclusion paths.
 *
 * Paths are compared case-insensitively and windows paths ignore the separator
 * that was used for them, so "C:/Games" and "c:\games" are the same folder.
 */
function comparisonKey(path: string | null | undefined): string {
  const normalized = normalizeExclusionPath(path);

  const isWindowsPath = /^[a-zA-Z]:/.test(normalized) || normalized.startsWith('\\\\');
  const unified = isWindowsPath ? normalized.replace(/\//g, '\\') : normalized;

  return unified.toLowerCase();
}

/** Case-insensitive comparison of two exclusion paths. */
function isSamePath(a: string, b: string): boolean {
  return comparisonKey(a) === comparisonKey(b);
}

/** One rejected entry as it was reported by the core. */
export interface CorePathsError {
  /** The reason in the terms of the service. */
  code: FolderExclusionErrorCode;

  /** The number of the rejected entry, starting at 1. */
  entry?: number;

  /** The path of the rejected entry, if the core reported one. */
  path?: string;

  /**
   * The machine readable code of the core. It is only set when the core sent
   * one - older versions only send the English message.
   */
  coreCode?: CoreValidationErrorCode;

  /** The limit of the core, if the error is about a limit. */
  limit?: number;
}

/**
 * Maps a machine readable validation error code of the core to the reason of
 * the service. Returns undefined for codes that have no own reason: those are
 * explained by the translated message of the code only.
 */
export function folderExclusionCodeFor(coreCode: CoreValidationErrorCode): FolderExclusionErrorCode | undefined {
  switch (coreCode) {
    case 'too-many':
      return 'tooMany';
    case 'is-root':
      return 'rootPath';
    case 'not-absolute':
      return 'notAbsolute';
    case 'empty':
      return 'emptyPath';
    case 'duplicate':
      return 'duplicate';
    case 'not-exists':
    case 'not-dir':
    case 'cannot-access':
      return 'unavailablePath';
    case 'too-long':
    case 'invalid-chars':
    case 'invalid-format':
    case 'not-allowed':
      return undefined;
  }
}

/**
 * Parses the error text that the core returns when "filter/excludePaths" is
 * rejected.
 *
 * The core appends a machine readable code and its parameters to the message
 * (see base/config/errcode.go); that code is used whenever it is there. Older
 * cores only send a plain English message, so the entry number and the path are
 * additionally extracted from the text as a fallback.
 *
 * Returns null if the text is not a known validation error.
 */
export function parseCorePathsError(message: string | null | undefined): CorePathsError | null {
  const text = message ?? '';
  const parsed = parseValidationError(text);

  // The core sent a code: the message does not have to be parsed.
  if (parsed.code !== undefined) {
    // Only the parameters that the core really sent are part of the result, so
    // that a caller can compare the error with a plain object.
    const coded: CorePathsError = {
      code: folderExclusionCodeFor(parsed.code) ?? 'saveFailed',
      coreCode: parsed.code,
    };
    if (parsed.entry !== undefined) {
      coded.entry = parsed.entry;
    }
    if (parsed.path !== undefined) {
      coded.path = parsed.path;
    }
    if (parsed.limit !== undefined) {
      coded.limit = parsed.limit;
    }

    return coded;
  }

  // Older cores only send the English text of the error.
  if (text.includes('too many folders')) {
    return { code: 'tooMany' };
  }

  const match = /entry #(\d+) \(("(?:[^"\\]|\\.)*")\):\s*(.*)/.exec(text);
  if (match === null) {
    return null;
  }

  const entry = Number(match[1]);
  const path = unquoteGoString(match[2]);
  const reason = match[3].toLowerCase();

  if (reason.includes('filesystem roots cannot be excluded')) {
    return { code: 'rootPath', entry, path };
  }

  if (
    reason.includes('folder does not exist')
    || reason.includes('cannot access folder')
    || reason.includes('not a folder')
    || reason.includes('not a directory')
  ) {
    return { code: 'unavailablePath', entry, path };
  }

  return null;
}


/** Returns a printable message for an unknown error value. */
export function errorMessage(err: unknown): string {
  if (err instanceof Error) {
    return err.message;
  }

  if (typeof err === 'string') {
    return err;
  }

  return String(err);
}

/**
 * FolderExclusionsService reads and writes the "filter/excludePaths" option of
 * the core. This is the same option that is rendered in the settings page as
 * an ordered list with a "Browse" button.
 *
 * All write operations are serialized through a queue and always start from the
 * value that is known to be current, so two quick add/remove requests can not
 * overwrite each other.
 */
@Injectable({ providedIn: 'root' })
export class FolderExclusionsService {
  private readonly configService = inject(ConfigService);

  /** All folders that are currently excluded, always free of duplicates. */
  readonly paths$: Observable<string[]> = this.configService
    .watch<StringArraySetting>(FOLDER_EXCLUSIONS_SETTING_KEY)
    .pipe(
      map(paths => dedupePaths(paths)),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

  /** The last known value of the option, used for read-modify-write. */
  private knownPaths: string[] | null = null;

  /** Tail of the write queue. */
  private writeQueue: Promise<unknown> = Promise.resolve();

  /** Number of writes that are queued or in flight. */
  private pendingWrites = 0;

  constructor() {
    // The echo of the core is authoritative while no write is queued: as soon
    // as a write is in flight the value saved by us wins (see savePaths()).
    this.paths$.subscribe(paths => {
      if (this.pendingWrites === 0) {
        this.knownPaths = paths;
      }
    });
  }

  /**
   * Adds the given folder to the exclusions.
   *
   * @throws {FolderExclusionError} if the path is empty, not absolute, a
   * filesystem root, already excluded or if the value can not be saved.
   */
  add(path: string): Promise<void> {
    return this.enqueue(() => this.addNow(path));
  }

  /** Removes the given folder from the exclusions. Unknown paths are ignored. */
  remove(path: string): Promise<void> {
    return this.enqueue(() => this.removeNow(path));
  }

  /** Runs the given task after all previously queued writes have finished. */
  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    this.pendingWrites++;

    // the queue must continue even if the previous write failed
    const run = this.writeQueue.then(task, task);

    this.writeQueue = run.then(
      () => {
        this.pendingWrites--;
      },
      () => {
        this.pendingWrites--;
      },
    );

    return run;
  }

  /** Implementation of {@link add}, executed inside the write queue. */
  private async addNow(path: string): Promise<void> {
    const normalized = normalizeExclusionPath(path);

    if (normalized === '') {
      throw new FolderExclusionError('emptyPath', 'no folder was selected', normalized);
    }

    // a root is an absolute path as well, so this has to be checked first
    if (isRootPath(normalized)) {
      throw new FolderExclusionError(
        'rootPath',
        'the root "' + normalized + '" can not be excluded',
        normalized,
      );
    }

    if (!isAbsolutePath(normalized)) {
      throw new FolderExclusionError(
        'notAbsolute',
        '"' + normalized + '" is not an absolute path',
        normalized,
      );
    }

    // inside the queue no other write is in flight, so the current value is
    // the value we have to base our update on
    const paths = await this.readPaths();

    if (paths.some(existing => isSamePath(existing, normalized))) {
      throw new FolderExclusionError(
        'duplicate',
        '"' + normalized + '" is already excluded',
        normalized,
      );
    }

    if (paths.length >= MAX_EXCLUDE_PATHS) {
      throw new FolderExclusionError(
        'tooMany',
        'at most ' + MAX_EXCLUDE_PATHS + ' folders may be excluded',
        normalized,
      );
    }

    await this.savePaths([...paths, normalized]);
  }

  /** Implementation of {@link remove}, executed inside the write queue. */
  private async removeNow(path: string): Promise<void> {
    const normalized = normalizeExclusionPath(path);
    const paths = await this.readPaths();
    const remaining = paths.filter(existing => !isSamePath(existing, normalized));

    if (remaining.length === paths.length) {
      return;
    }

    await this.savePaths(remaining);
  }

  /** Returns the current value of the option, using the cached value if possible. */
  private async readPaths(): Promise<string[]> {
    if (this.knownPaths !== null) {
      return [...this.knownPaths];
    }

    let paths: string[];

    try {
      paths = await firstValueFrom(this.paths$.pipe(take(1), timeout(READ_TIMEOUT_MS)));
    } catch (err) {
      throw new FolderExclusionError(
        'readFailed',
        'could not read the excluded folders within ' + (READ_TIMEOUT_MS / 1000) + 's: ' + errorMessage(err),
      );
    }

    this.knownPaths = paths;

    return [...paths];
  }

  /** Writes the list of excluded folders back to the core. */
  private async savePaths(paths: string[]): Promise<void> {
    try {
      await firstValueFrom(this.configService.save(FOLDER_EXCLUSIONS_SETTING_KEY, paths));
    } catch (err) {
      throw this.saveFailed(err);
    }

    // The value we have just saved is the current one. The echo of the watcher
    // may arrive later (or not at all), until then the cache must not fall back
    // to the previous value, otherwise the next read-modify-write would lose
    // the change.
    this.knownPaths = [...paths];
  }

  /**
   * Maps a failed write to a typed error. The core validates the whole list, so
   * a rejection usually names the entry that is wrong: the entry number and the
   * path are extracted to explain the problem in the language of the user. The
   * machine readable code of the core is kept, so the UI can translate it.
   */
  private saveFailed(err: unknown): FolderExclusionError {
    const message = errorMessage(err);
    const parsed = parseCorePathsError(message);

    if (parsed !== null) {
      return new FolderExclusionError(
        parsed.code,
        stripValidationCodeTag(message),
        parsed.path,
        parsed.entry,
        { coreCode: parsed.coreCode, limit: parsed.limit },
      );
    }

    return new FolderExclusionError('saveFailed', stripValidationCodeTag(message));
  }

}
