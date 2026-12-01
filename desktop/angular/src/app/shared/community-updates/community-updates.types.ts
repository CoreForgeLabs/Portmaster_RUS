/**
 * Types of the community update channel API.
 *
 * The API is served by the core of the RUS fork and mirrors the JSON of
 * `service/updates/community.Status` (see service/core/community_api.go).
 */

/** The update channels the core knows about, see `core/updateChannel`. */
export type UpdateChannel = 'community' | 'official' | 'off';

/** An asset of a community release. */
export interface CommunityUpdateAsset {
  /** The file name of the asset. */
  name: string;
  /** The size of the asset in bytes. */
  size: number;
  /** The download URL of the asset. */
  url: string;
}

/**
 * State of the community update channel.
 *
 * This is what `GET /api/v1/updates/community` returns: the last known state
 * without performing a network request of its own.
 */
export interface CommunityUpdateStatus {
  /** The configured update channel. */
  channel: string;
  /** The version that is currently running. */
  currentVersion: string;
  /** The version of the latest community release. */
  availableVersion?: string;
  /** The version that was installed by the community updater, if any. */
  installedVersion?: string;
  /** The release tag of the latest community release, e.g. "v2.2.9-r3". */
  tag?: string;
  /** Whether the available release is newer than the installed one. */
  isNewer: boolean;
  /** The link to the release on GitHub. */
  releaseUrl?: string;
  /** The release notes (the body of the GitHub release). */
  notes?: string;
  /** The publication date of the release. */
  publishedAt?: string;
  /** The URL of the update manifest, if the release provides one. */
  manifestUrl?: string;
  /** The assets of the release. */
  assets?: CommunityUpdateAsset[];
  /**
   * Whether this answer reports the last known release instead of a freshly
   * checked one, because GitHub rate limited the check (the anonymous quota of
   * 60 requests per hour is shared per address) or could not be reached.
   *
   * A stale answer is not an error: the shown release is the last one that was
   * confirmed, and `lastError` says why it could not be confirmed again.
   */
  stale?: boolean;
  /**
   * The time of the last successful check that produced this data. For a stale
   * answer this is the time the cached release was fetched, so it also tells how
   * old the shown version is.
   */
  checkedAt?: string;
  /**
   * Human readable reason why this answer is stale. Empty or absent for a fresh
   * answer.
   */
  lastError?: string;
}

/**
 * The data the community updates dialog is opened with.
 */
export interface CommunityUpdatesDialogData {
  /**
   * Whether the dialog should check for a newer release right after it was
   * opened. Used by the "Check for updates" entry of the navigation menu, the
   * "What's new" entry opens the dialog without it.
   */
  autoCheck?: boolean;
}

/** The body of `POST /api/v1/updates/community/install`. */
export interface CommunityUpdateInstallRequest {
  /** Required by the API: an update is never installed without it. */
  confirm: boolean;
  /** Optionally pin the installation to one exact release tag. */
  tag?: string;
}
