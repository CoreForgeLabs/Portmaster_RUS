import { HttpClient, HttpParams } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  HostListener,
  Inject,
  OnDestroy,
  OnInit,
  inject,
} from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { PORTMASTER_HTTP_API_ENDPOINT } from '@safing/portmaster-api';
import { SFNG_DIALOG_REF, SfngDialogRef } from '@safing/ui';
import { Observable, Subject, catchError, map, of, switchMap, takeUntil, tap, timeout } from 'rxjs';
import { isRootPath } from 'src/app/shared/folder-exclusions/folder-exclusions.service';
import {
  coreValidationErrorKey,
  hasRequiredCoreParams,
  isCoreValidationErrorCode,
} from 'src/app/shared/config/validation-error';

/** A request to the core is given up after this many milliseconds. */
const REQUEST_TIMEOUT = 10000;

/** A single directory in a directory listing. */
export interface DirEntry {
  name: string;
  path: string;
}

/**
 * Response of the "fs/dirs" API endpoint. An empty "path" request returns
 * the available volumes (drives) instead.
 */
export interface DirListing {
  path?: string;
  parent?: string;
  dirs: DirEntry[];
  /**
   * The human readable error of the core, in English. It is only used as a
   * fallback for a core that does not send a code.
   */
  error?: string;
  /** True when the directory has more entries than the response contains. */
  truncated?: boolean;
  /**
   * The machine readable code of the error (see base/config/errcode.go). It is
   * translated with "config.errors.<code>", so the English text of the core
   * never reaches the user.
   */
  code?: string;
  /** The parameters of the code, for example the requested path. */
  params?: Record<string, string>;
}

/** Data passed to the folder picker dialog. */
export interface DirBrowserData {
  /** The path that should be opened initially. If empty the drives are shown. */
  path?: string;
}

/**
 * The state that one request of the picker produced. Every request produces
 * exactly one state and only the state of the newest request is applied, so a
 * late answer can never overwrite the folder the user is looking at.
 */
interface LocalizedText {
  /** The translation key of the message, empty if there is no message. */
  key: string;

  /** The parameters for the translation, if the message has any. */
  params?: Record<string, string>;
}

interface DirBrowserState {
  /** The listing that should be shown. */
  listing: DirListing;

  /** The path that should stay in the manual input, if it differs. */
  manualPath?: string;

  /** The message that explains a failed request, empty if there is none. */
  error: LocalizedText;

  /** Technical text of the failed request, only shown as details. */
  errorDetail: string;
}

/** The result of one "list this folder" request. */
type ListingResult =
  | { kind: 'listing'; listing: DirListing }
  | { kind: 'failure'; error: unknown };

/**
 * DirBrowserComponent is a folder picker that is implemented completely in the
 * UI: it only uses the "fs/dirs" API endpoint to list directories. The selected
 * folder is returned via the dialog reference.
 *
 * All requests go through one observable chain (${requestPath} + switchMap), so
 * entering a folder twice in a row cancels the first request instead of racing
 * it. The picker is opened with "autoclose: false" by its callers, so it brings
 * its own Escape handler, its own focus handling and a cancel button.
 */
@Component({
  selector: 'app-dir-browser',
  templateUrl: './dir-browser.component.html',
  styleUrls: ['./dir-browser.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DirBrowserComponent implements OnInit, OnDestroy {
  readonly dialogRef: SfngDialogRef<DirBrowserComponent, string, DirBrowserData> = inject(SFNG_DIALOG_REF);

  private readonly http = inject(HttpClient);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly translate = inject(TranslateService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The currently opened directory. Empty means "showing the drives". */
  currentPath = '';

  /** The last received directory listing. */
  listing: DirListing = { dirs: [] };

  /** The path typed into the manual input field. */
  manualPath = '';

  /** Whether or not a directory listing is currently loading. */
  loading = false;

  /**
   * Translation key of the message of the last failed request, empty if there is
   * none. The key is translated in the template, so a language change applies
   * without repeating the request.
   */
  errorKey = '';

  /** Parameters for the translation of the message. */
  errorParams: Record<string, string> = {};

  /** The translated message of the last failed request, empty if there is none. */
  get errorMsg(): string {
    return this.errorKey === '' ? '' : this.translate.instant(this.errorKey, this.errorParams);
  }

  /** Technical text of the last failed request, shown as collapsed details. */
  errorDetail = '';

  /** The paths that should be listed, the newest one wins. */
  private readonly requestPath$ = new Subject<string>();

  /** Emits when the picker is destroyed so no late answer can touch the state. */
  private readonly destroy$ = new Subject<void>();

  /** Guards against closing the dialog more than once. */
  private closing = false;

  constructor(@Inject(PORTMASTER_HTTP_API_ENDPOINT) private readonly httpAPI: string) { }

  ngOnInit(): void {
    this.requestPath$
      .pipe(
        tap(() => {
          this.loading = true;
          this.errorKey = '';
          this.errorParams = {};
          this.errorDetail = '';
          this.changeDetector.markForCheck();
        }),
        // A new request cancels the previous one: the outdated answer is not
        // only ignored, it is never delivered at all.
        switchMap(requested => this.load(requested)),
        takeUntil(this.destroy$),
      )
      .subscribe(state => this.applyState(state));

    this.open(this.dialogRef.data?.path ?? '');
    this.focusInitialElement();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /**
   * Returns the parent directory or an empty string to show the drives.
   */
  get parent(): string {
    return this.listing.parent ?? '';
  }

  /**
   * Whether the currently opened path is a filesystem root, for example a drive
   * letter like "C:" or the unix root "/". Roots cannot be excluded, because that
   * would exclude every process of the system, so selecting it is disabled.
   *
   * The rule itself lives in isRootPath() so the picker and the dialog that
   * stores the value cannot drift apart.
   */
  get isRoot(): boolean {
    return isRootPath(this.currentPath);
  }

  /** Opens the given directory (or the drive list if path is empty). */
  open(path: string): void {
    this.requestPath$.next((path ?? '').trim());
  }

  /** Enters the given sub-directory. */
  enter(dir: DirEntry): void {
    this.open(dir.path);
  }

  /** Goes one directory up, or back to the drive list. */
  goUp(): void {
    this.open(this.parent);
  }

  /** Reloads the currently opened directory. */
  refresh(): void {
    this.open(this.currentPath);
  }

  /** Opens the path that was typed into the manual input field. */
  goManual(): void {
    const path = this.manualPath.trim();
    if (path === '') {
      return;
    }

    this.open(path);
  }

  /** Closes the picker without selecting a folder. */
  close(): void {
    if (this.closing) {
      return;
    }

    this.closing = true;
    this.dialogRef.close();
  }

  /** Returns the currently opened folder to the caller. */
  select(): void {
    // While a listing is loading the shown path belongs to the previous folder,
    // so it must not be handed back as the user's choice.
    if (this.loading || this.closing || this.currentPath === '' || this.isRoot) {
      return;
    }

    this.closing = true;
    this.dialogRef.close(this.currentPath);
  }

  /**
   * The picker is opened with "autoclose: false" so Escape is handled here.
   * "defaultPrevented" keeps a dialog that is opened on top of the picker (for
   * example a confirmation) in charge of its own Escape.
   */
  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented) {
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
      return;
    }

    if (event.key === 'Tab') {
      this.trapFocus(event);
    }
  }

  /**
   * Loads one folder. A folder that cannot be opened falls back to the drive
   * list - inside the same chain, so the fallback is cancelled together with
   * the request it belongs to.
   */
  private load(requested: string): Observable<DirBrowserState> {
    return this.fetch(requested).pipe(
      map(listing => ({ kind: 'listing', listing } as ListingResult)),
      catchError(error => of<ListingResult>({ kind: 'failure', error })),
      switchMap(result => {
        if (result.kind === 'failure') {
          const errorDetail = this.describeError(result.error);
          const error = this.localizedError(result.error, errorDetail, requested);
          const status = (result.error as any)?.status;

          // A folder that the core rejected (for example because it does not
          // exist) falls back to the drive list so the picker stays usable. A
          // core that cannot be reached or that failed internally is not
          // retried: the message explains what happened and the current view is
          // kept instead of replacing it with a drive list that cannot load.
          if (requested !== '' && status >= 400 && status < 500) {
            return this.withDrivesFallback(requested, error, errorDetail);
          }

          return of<DirBrowserState>({ listing: this.listing, error, errorDetail });
        }

        const listing = result.listing;
        if (!!listing.error && requested !== '') {
          const errorDetail = listing.error;

          return this.withDrivesFallback(requested, this.localizedListingError(listing, requested), errorDetail);
        }

        return of<DirBrowserState>({
          listing,
          error: listing.error ? this.localizedListingError(listing, requested) : { key: '' },
          errorDetail: listing.error ?? '',
        });
      }),
    );
  }

  /**
   * Returns the drive list while keeping the message of the failed request and
   * the path the user typed, so the fallback can never overwrite them.
   */
  private withDrivesFallback(
    requested: string,
    error: LocalizedText,
    errorDetail: string,
  ): Observable<DirBrowserState> {
    if (requested === '') {
      return of<DirBrowserState>({ listing: { dirs: [] }, error, errorDetail });
    }

    return this.fetch('').pipe(
      catchError(() => of<DirListing>({ dirs: [] })),
      map(drives => ({
        listing: drives,
        manualPath: requested,
        error,
        errorDetail,
      })),
    );
  }

  private fetch(path: string) {
    const params = new HttpParams().set('path', path);

    // A folder on a share that is not reachable never answers, so the picker
    // would keep "Loading…" forever. The timeout turns that into the regular
    // "not reachable" message of the picker.
    return this.http.get<DirListing>(`${this.httpAPI}/v1/fs/dirs`, { params }).pipe(
      timeout(REQUEST_TIMEOUT),
    );
  }

  /** Applies the state of the newest request to the component. */
  private applyState(state: DirBrowserState): void {
    this.loading = false;
    this.apply(state.listing, state.manualPath);
    this.errorKey = state.error.key;
    this.errorParams = state.error.params ?? {};
    this.errorDetail = state.errorDetail;
    this.changeDetector.markForCheck();
  }

  private apply(listing: DirListing, manualPath?: string) {
    this.listing = {
      path: listing.path ?? '',
      parent: listing.parent ?? '',
      dirs: listing.dirs ?? [],
      error: listing.error ?? '',
      truncated: !!listing.truncated,
    };
    this.currentPath = this.listing.path ?? '';
    this.manualPath = manualPath ?? this.currentPath;
  }

  /** All elements of the picker that can receive the focus. */
  private focusableElements(): HTMLElement[] {
    const selector = [
      'button:not([disabled])',
      'input:not([disabled])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      'a[href]',
      '[tabindex]:not([tabindex="-1"])',
    ].join(',');

    return Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>(selector))
      .filter(element => element.tabIndex !== -1);
  }

  /**
   * Moves the focus into the picker so that Tab does not start in the page
   * that is covered by the dialog.
   */
  private focusInitialElement(): void {
    const input = this.host.nativeElement.querySelector<HTMLInputElement>('.toolbar input.current-path');
    const target = input ?? this.focusableElements()[0];

    target?.focus();
  }

  /**
   * A minimal focus trap: the dialog container of "@safing/ui" has no focus
   * trap of its own, so Tab is kept inside the picker here.
   */
  private trapFocus(event: KeyboardEvent): void {
    const focusable = this.focusableElements();
    if (focusable.length === 0) {
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement as HTMLElement | null;
    const inside = !!active && this.host.nativeElement.contains(active);

    if (!inside) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
      return;
    }

    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
      return;
    }

    if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /**
   * Returns the technical text of a failed request. For a request that never
   * reached the core there is no useful text (it is the URL of the request), so
   * an empty string is returned instead.
   */
  private describeError(err: any): string {
    const body = err?.error;
    if (body && typeof body === 'object' && typeof body.error === 'string' && body.error !== '') {
      return body.error;
    }

    if (typeof body === 'string' && body.trim() !== '') {
      return body.trim();
    }

    if (err?.status === 0) {
      return '';
    }

    if (typeof err?.message === 'string' && err.message !== '') {
      return err.message;
    }

    if (typeof err?.status === 'number') {
      return 'HTTP ' + err.status;
    }

    return '';
  }

  /** Maps a failed request to a message that the template translates. */
  private localizedError(err: any, detail: string, requested: string): LocalizedText {
    // The error response of the core carries the code of the error class.
    const body = err?.error;
    if (body && typeof body === 'object') {
      const fromCode = this.localizedCoreCode(body.code, body.params);
      if (fromCode !== null) {
        return fromCode;
      }
    }

    const fromCore = this.coreErrorMessage(detail, requested);
    if (fromCore !== null) {
      return fromCore;
    }

    if (typeof err?.status !== 'number' || err.status === 0) {
      return { key: 'folderExclusions.errorUnreachable' };
    }

    return { key: 'folderExclusions.errorGeneric', params: { status: String(err.status) } };
  }

  /**
   * Maps the error text of a folder listing to a localized message. The core
   * answers with plain English strings (see base/api/endpoints_fs.go), which
   * must never be shown in the localized UI as they are.
   */
  private localizedListingError(listing: DirListing, requested: string): LocalizedText {
    // The core sends the code of the error class, which is translated here.
    const fromCode = this.localizedCoreCode(listing.code, listing.params);
    if (fromCode !== null) {
      return fromCode;
    }

    const fromCore = this.coreErrorMessage(listing.error ?? '', requested);

    // the core rejected the folder without a text that is known here: the
    // generic "cannot be opened" message is still better than raw English
    return fromCore ?? { key: 'folderExclusions.errorCannotAccess', params: { path: requested } };
  }

  /**
   * Returns the message of a machine readable code of the core as a key that the
   * template translates, or null if the code is not known here.
   */
  private localizedCoreCode(
    code: string | null | undefined,
    params?: Record<string, string> | null,
  ): LocalizedText | null {
    if (!isCoreValidationErrorCode(code) || !hasRequiredCoreParams(code, params)) {
      return null;
    }

    const key = coreValidationErrorKey(code);

    // a key that the dictionary does not have would be shown as the key itself
    return this.translate.instant(key) === key ? null : { key, params: params ?? {} };
  }

  /**
   * Returns the localized message for a known error text of the core.
   *
   * This is the fallback for a core that does not send the code of the error
   * (see DirListing.code); the code is always preferred.
   */
  private coreErrorMessage(message: string, requested: string): LocalizedText | null {
    const text = (message ?? '').toLowerCase();
    if (text === '') {
      return null;
    }

    if (text.includes('not absolute')) {
      return { key: 'folderExclusions.notAbsolute' };
    }

    if (text.includes('not a directory') || text.includes('is a file') || text.includes('not a folder')) {
      return { key: 'folderExclusions.errorNotDirectory', params: { path: requested } };
    }

    if (
      text.includes('cannot access')
      || text.includes('does not exist')
      || text.includes('cannot read')
      || text.includes('no such')
    ) {
      return { key: 'folderExclusions.errorCannotAccess', params: { path: requested } };
    }

    return null;
  }
}
