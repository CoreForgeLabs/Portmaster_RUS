import { HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
  inject,
} from '@angular/core';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ConfigService } from '@safing/portmaster-api';
import { SfngDialogRef, SfngDialogService, SFNG_DIALOG_REF } from '@safing/ui';
import { Subject, take, takeUntil } from 'rxjs';
import { ActionIndicatorService } from 'src/app/shared/action-indicator';
import { CommunityUpdatesService } from './community-updates.service';
import { CommunityUpdateStatus, CommunityUpdatesDialogData, UpdateChannel } from './community-updates.types';

/**
 * Shows the release notes of the community update channel and lets the user
 * check for and install a newer community release.
 *
 * The dialog is opened from the navigation menu, see `NavigationComponent`.
 * The API it talks to lives in `service/core/community_api.go` of the core.
 */
@Component({
  selector: 'app-community-updates-dialog',
  standalone: true,
  imports: [CommonModule, TranslateModule],
  templateUrl: './community-updates-dialog.html',
  styleUrls: ['./community-updates-dialog.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommunityUpdatesDialog implements OnInit, OnDestroy {
  private readonly updates = inject(CommunityUpdatesService);
  private readonly dialogRef = inject<SfngDialogRef<CommunityUpdatesDialog>>(SFNG_DIALOG_REF);
  private readonly actionIndicator = inject(ActionIndicatorService);
  private readonly dialog = inject(SfngDialogService);
  private readonly translate = inject(TranslateService);
  private readonly configService = inject(ConfigService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  /** The data the dialog was opened with, see {@link CommunityUpdatesDialogData}. */
  private readonly data: CommunityUpdatesDialogData = this.dialogRef.data ?? {};

  /** Whether the check requested by the navigation menu is still pending. */
  private autoCheckPending = this.data.autoCheck === true;

  /**
   * The update channels the switcher offers together with their i18n label.
   *
   * The labels live in the existing dictionaries only, no keys are added:
   * `configValues.<value>` is the shared value dictionary of the settings UI.
   */
  readonly channelOptions: ReadonlyArray<{ value: UpdateChannel; label: string }> = [
    { value: 'community', label: 'configValues.community' },
    { value: 'official', label: 'configValues.official' },
    { value: 'off', label: 'configValues.off' },
  ];

  /** The configured update channel, `null` while the configuration loads. */
  channel: UpdateChannel | null = null;

  /** Whether the update channel is currently being saved. */
  channelSaving = false;

  /** The last known state of the community update channel. */
  status: CommunityUpdateStatus | null = null;

  /** Whether a request of the dialog is currently in flight. */
  loading = false;

  /** Whether a community release is currently being installed. */
  installing = false;

  /** Non-empty if the last request failed. */
  errorMsg = '';

  /** Whether the confirmation of the installation is currently open. */
  private confirmOpen = false;

  ngOnInit() {
    this.updates.channel$
      .pipe(takeUntil(this.destroy$))
      .subscribe(channel => {
        this.channel = channel;

        // The community endpoints refuse to work on any other channel, so only
        // ask for the status when the core is actually using it.
        if (channel === 'community') {
          this.loadStatus(() => this.runAutoCheck());
          return;
        }

        // the community endpoints do not exist on the other channels: a status
        // that was loaded before must not be shown (or acted upon) any more
        this.status = null;
        this.errorMsg = '';
        this.loading = false;
        this.cdr.markForCheck();
      });
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /**
   * Runs the check the navigation menu asked for by opening the dialog.
   *
   * It runs only once and only after the last known state has been loaded:
   * a check that overtakes the status request would be overwritten by it.
   */
  private runAutoCheck() {
    if (!this.autoCheckPending) {
      return;
    }

    this.autoCheckPending = false;
    this.checkForUpdates();
  }

  /** Whether the core uses the community update channel. */
  get isCommunityChannel(): boolean {
    return this.channel === 'community';
  }

  /** Whether the core fell back to the official Safing updater. */
  get isOfficialChannel(): boolean {
    return this.channel === 'official';
  }

  /** Whether software update checks are disabled completely. */
  get isChannelOff(): boolean {
    return this.channel === 'off';
  }

  /**
   * Whether a newer release is available and nothing is running right now.
   *
   * The install endpoint only exists on the community channel, so a release
   * that is left over from a previous channel can never be installed.
   */
  get canInstall(): boolean {
    return this.isCommunityChannel && !!this.status?.isNewer && !this.loading && !this.installing;
  }

  /**
   * Whether the install button is shown. It stays visible while the
   * installation runs, so that the button can report its progress.
   */
  get showInstall(): boolean {
    return this.isCommunityChannel && (this.installing || !!this.status?.isNewer);
  }

  /** The release notes of the available release, if there are any. */
  get notes(): string {
    return this.status?.notes?.trim() ?? '';
  }

  /** The publication date of the available release, if the core reported one. */
  get publishedAt(): Date | null {
    const raw = this.status?.publishedAt;
    if (!raw) {
      return null;
    }

    const date = new Date(raw);
    // Go encodes a zero time as year 1, which is not a real release date.
    if (isNaN(date.getTime()) || date.getFullYear() <= 1) {
      return null;
    }

    return date;
  }

  /**
   * The time of the last successful update check, if the core knows one.
   *
   * For a stale answer this is the time the cached release was fetched, so it
   * also tells how old the shown version is.
   */
  get checkedAt(): Date | null {
    const raw = this.status?.checkedAt;
    if (!raw) {
      return null;
    }

    const date = new Date(raw);
    // Go encodes a zero time as year 1, which is not a real check time.
    if (isNaN(date.getTime()) || date.getFullYear() <= 1) {
      return null;
    }

    return date;
  }

  /**
   * Why the shown state is not freshly confirmed (GitHub rate limit, network
   * failure). Empty for a fresh answer.
   */
  get staleReason(): string {
    return this.status?.stale ? (this.status?.lastError ?? '').trim() : '';
  }

  /** Whether the shown state comes from the cache instead of a fresh check. */
  get isStale(): boolean {
    return this.status?.stale === true;
  }

  /** Closes the dialog. */
  close() {
    this.dialogRef.close();
  }

  /**
   * Loads the last known state of the channel without a network request.
   *
   * @param onLoaded Called once the state has been loaded or the request failed.
   */
  loadStatus(onLoaded?: () => void) {
    this.loading = true;
    this.errorMsg = '';
    this.cdr.markForCheck();

    this.updates.getStatus()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: status => {
          this.status = status;
          this.loading = false;
          this.cdr.markForCheck();
          onLoaded?.();
        },
        error: (err: unknown) => {
          this.loading = false;
          this.errorMsg = this.describeError(err);
          this.cdr.markForCheck();
          onLoaded?.();
        },
      });
  }

  /** Forces the core to look for a newer community release. */
  checkForUpdates() {
    if (this.loading || this.installing) {
      return;
    }

    this.loading = true;
    this.errorMsg = '';
    this.cdr.markForCheck();

    this.updates.check()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.actionIndicator.success(this.translate.instant('updates.checked'));
          this.loadStatus();
        },
        error: (err: unknown) => {
          this.loading = false;
          this.errorMsg = this.describeError(err);
          this.actionIndicator.error(
            this.translate.instant('updates.failedCheck'),
            this.errorMsg,
          );
          this.cdr.markForCheck();
        },
      });
  }

  /**
   * Switches the update channel by saving `core/updateChannel`.
   *
   * The dialog does not keep a local copy of the new value: the channel is
   * watched from the core configuration, so the switch and the warnings that
   * depend on it (`updates.officialWarning`, `updates.channelOff`) update as
   * soon as the core reports the new value.
   */
  setChannel(value: UpdateChannel) {
    if (this.channelSaving || this.channel === value) {
      return;
    }

    this.channelSaving = true;
    this.cdr.markForCheck();

    this.configService.save('core/updateChannel', value)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.channelSaving = false;

          if (value !== 'community') {
            this.status = null;
            this.errorMsg = '';
            this.loading = false;
          }

          this.actionIndicator.success(
            this.translate.instant('config.core/updateChannel.name'),
            this.translate.instant('configValues.' + value),
          );
          this.cdr.markForCheck();
        },
        error: (err: unknown) => {
          this.channelSaving = false;
          this.actionIndicator.error(
            this.translate.instant('config.core/updateChannel.name'),
            this.describeError(err),
          );
          this.cdr.markForCheck();
        },
      });
  }

  /**
   * Asks for confirmation and then installs the available community release.
   *
   * The installation restarts the core, which interrupts every connection of
   * the system, so it must never run from a single click.
   */
  installUpdate() {
    if (!this.canInstall || this.confirmOpen) {
      return;
    }

    this.confirmOpen = true;

    const version = this.status?.availableVersion || this.status?.tag || '';

    const ref = this.dialog.confirm({
      header: this.translate.instant('updates.installConfirmTitle', { version }),
      caption: this.translate.instant('common.caution'),
      message: this.translate.instant('updates.installConfirmText', { version }),
      canCancel: true,
      buttons: [
        {
          id: 'no',
          text: this.translate.instant('common.cancel'),
          class: 'outline',
        },
        {
          id: 'yes',
          text: this.translate.instant('updates.install'),
          class: 'danger',
        },
      ],
    });

    ref.onClose
      .pipe(take(1), takeUntil(this.destroy$))
      .subscribe(action => {
        this.confirmOpen = false;

        if (action !== 'yes') {
          return;
        }

        this.startInstall();
      });
  }

  /** Installs the release that the user confirmed. */
  private startInstall() {
    this.installing = true;
    this.errorMsg = '';
    this.cdr.markForCheck();

    this.updates.install(this.status?.tag)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.installing = false;

          const installed = this.status?.availableVersion || this.status?.tag || '';

          // The core restarts right after the response, so the new version is
          // only shown once the UI reconnected. Hide the install button now.
          if (this.status) {
            this.status = {
              ...this.status,
              isNewer: false,
              currentVersion: this.status.availableVersion || this.status.currentVersion,
            };
          }

          this.actionIndicator.success(
            this.translate.instant('updates.installed'),
            this.translate.instant('updates.installedDetail', { version: installed }),
          );
          this.cdr.markForCheck();
        },
        error: (err: unknown) => {
          this.installing = false;
          this.errorMsg = this.describeError(err);
          this.actionIndicator.error(
            this.translate.instant('updates.failedInstall'),
            this.errorMsg,
          );
          this.cdr.markForCheck();
        },
      });
  }

  /**
   * Returns a localized message for a failed request.
   *
   * The API answers errors with a plain English text. It is only used to tell
   * the known cases apart: the text that is shown is always translated.
   */
  private describeError(err: unknown): string {
    const status = err instanceof HttpErrorResponse ? err.status : 0;

    if (status === 0) {
      return this.translate.instant('updates.errorUnreachable');
    }

    const text = this.technicalDetail(err).toLowerCase();

    if (text.includes('channel') || text.includes('disabled')) {
      return this.translate.instant('updates.errorChannelDisabled');
    }

    if (text.includes('rate limit') || text.includes('too many requests')) {
      return this.translate.instant('updates.errorRateLimited');
    }

    if (status >= 400) {
      return this.translate.instant('updates.errorGeneric', { status });
    }

    return this.translate.instant('updates.unknownError');
  }

  /**
   * Returns the technical text of a failed request, or an empty string if the
   * request did not deliver one (a request that never reached the core only
   * carries the URL of the endpoint).
   */
  private technicalDetail(err: unknown): string {
    if (typeof err === 'string') {
      return err.trim();
    }

    if (err instanceof HttpErrorResponse) {
      if (typeof err.error === 'string') {
        return err.error.trim();
      }

      if (!!err.error && typeof err.error === 'object' && 'message' in err.error) {
        return String((err.error as { message: unknown }).message).trim();
      }

      return err.status === 0 ? '' : err.message;
    }

    if (err instanceof Error) {
      return err.message;
    }

    return '';
  }
}
