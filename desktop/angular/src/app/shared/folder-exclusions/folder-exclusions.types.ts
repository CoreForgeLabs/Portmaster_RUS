/**
 * The configuration key of the core option that holds all folders which are
 * excluded from the privacy filter. The value is a list of absolute paths.
 */
import type { CoreValidationErrorCode } from '../config/validation-error';

export const FOLDER_EXCLUSIONS_SETTING_KEY = 'filter/excludePaths';

/**
 * The maximum number of folders that the core accepts in "filter/excludePaths"
 * (see maxExcludePathsEntries in service/firewall/filter-exclusions.go). The
 * list is checked for every new connection, so it must stay small.
 */
export const MAX_EXCLUDE_PATHS = 64;

/**
 * Reasons why a folder can not be added to the exclusions.
 *
 * - "emptyPath": no folder was given.
 * - "notAbsolute": the folder is not an absolute path.
 * - "rootPath": a whole drive (or the unix/UNC root) can not be excluded.
 * - "duplicate": the folder is already excluded.
 * - "tooMany": the limit of excluded folders is reached.
 * - "unavailablePath": a folder of the list does not exist (any more).
 * - "readFailed": the current value could not be read from the core.
 * - "saveFailed": the value could not be written to the core.
 */
export type FolderExclusionErrorCode =
  | 'emptyPath'
  | 'notAbsolute'
  | 'rootPath'
  | 'duplicate'
  | 'tooMany'
  | 'unavailablePath'
  | 'readFailed'
  | 'saveFailed';

/**
 * The details of a validation error of the core that do not fit into the code
 * of the service: the machine readable code of the core and the limit that a
 * code is about.
 */
export interface FolderExclusionErrorDetails {
  /** The machine readable code of the core (see base/config/errcode.go). */
  coreCode?: CoreValidationErrorCode;

  /** The limit that the core reported, for example the entry limit. */
  limit?: number;
}

/**
 * Typed error thrown by {@link FolderExclusionsService}. The UI uses the code
 * to decide which translation to show instead of matching error messages.
 */
export class FolderExclusionError extends Error {
  readonly code: FolderExclusionErrorCode;

  /** The path the error belongs to, if it is known. */
  readonly path?: string;

  /** The number of the list entry that was rejected, starting at 1. */
  readonly entry?: number;

  /**
   * The machine readable code of the core, if it sent one. The UI translates it
   * with "config.errors.<code>" instead of the English message of the core.
   */
  readonly coreCode?: CoreValidationErrorCode;

  /** The limit that the core reported, for example the entry limit. */
  readonly limit?: number;

  constructor(
    code: FolderExclusionErrorCode,
    message: string,
    path?: string,
    entry?: number,
    details?: FolderExclusionErrorDetails,
  ) {
    super(message);

    this.name = 'FolderExclusionError';
    this.code = code;
    this.path = path;
    this.entry = entry;
    this.coreCode = details?.coreCode;
    this.limit = details?.limit;

    // keep "instanceof" working when the class is transpiled
    Object.setPrototypeOf(this, FolderExclusionError.prototype);
  }

  /** Type-guard for {@link FolderExclusionError}. */
  static is(err: unknown): err is FolderExclusionError {
    return err instanceof FolderExclusionError;
  }
}

/** Data that can be passed to the "add folder to exclusions" dialog. */
export interface AddFolderExclusionDialogData {
  /** A folder that should be preselected in the dialog. */
  prefillPath?: string;

  /** Translation key that should be used as the title of the dialog. */
  title?: string;
}
