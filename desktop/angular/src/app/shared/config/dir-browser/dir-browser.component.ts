import { HttpClient, HttpParams } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  Inject,
  OnInit,
  inject,
} from '@angular/core';
import { PORTMASTER_HTTP_API_ENDPOINT } from '@safing/portmaster-api';
import { SFNG_DIALOG_REF, SfngDialogRef } from '@safing/ui';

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
  error?: string;
  /** True when the directory has more entries than the response contains. */
  truncated?: boolean;
}

/** Data passed to the folder picker dialog. */
export interface DirBrowserData {
  /** The path that should be opened initially. If empty the drives are shown. */
  path?: string;
}

/**
 * DirBrowserComponent is a folder picker that is implemented completely in the
 * UI: it only uses the "fs/dirs" API endpoint to list directories. The selected
 * folder is returned via the dialog reference.
 */
@Component({
  selector: 'app-dir-browser',
  templateUrl: './dir-browser.component.html',
  styleUrls: ['./dir-browser.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DirBrowserComponent implements OnInit {
  readonly dialogRef: SfngDialogRef<DirBrowserComponent, string, DirBrowserData> = inject(SFNG_DIALOG_REF);

  private readonly http = inject(HttpClient);
  private readonly changeDetector = inject(ChangeDetectorRef);

  /** The currently opened directory. Empty means "showing the drives". */
  currentPath = '';

  /** The last received directory listing. */
  listing: DirListing = { dirs: [] };

  /** The path typed into the manual input field. */
  manualPath = '';

  /** Whether or not a directory listing is currently loading. */
  loading = false;

  /** Non-empty if the last request failed or the API reported an error. */
  errorMsg = '';

  constructor(@Inject(PORTMASTER_HTTP_API_ENDPOINT) private readonly httpAPI: string) { }

  ngOnInit(): void {
    this.open(this.dialogRef.data?.path ?? '');
  }

  /** Returns the parent directory or an empty string to show the drives. */
  get parent(): string {
    return this.listing.parent ?? '';
  }

  /** Opens the given directory (or the drive list if path is empty). */
  open(path: string) {
    const requested = (path ?? '').trim();

    this.loading = true;
    this.errorMsg = '';
    this.changeDetector.markForCheck();

    this.fetch(requested).subscribe({
      next: (listing) => {
        this.loading = false;

        // If the requested directory cannot be opened, show the error and fall
        // back to the drive list so the user can keep navigating.
        if (!!listing.error && requested !== '') {
          this.errorMsg = listing.error;
          this.loadDrives(requested);
          return;
        }

        this.apply(listing);
        if (!!listing.error) {
          this.errorMsg = listing.error;
        }
        this.changeDetector.markForCheck();
      },
      error: (err) => {
        this.loading = false;
        this.errorMsg = this.describeError(err);
        this.changeDetector.markForCheck();
      },
    });
  }

  /** Enters the given sub-directory. */
  enter(dir: DirEntry) {
    this.open(dir.path);
  }

  /** Goes one directory up, or back to the drive list. */
  goUp() {
    this.open(this.parent);
  }

  /** Reloads the currently opened directory. */
  refresh() {
    this.open(this.currentPath);
  }

  /** Opens the path that was typed into the manual input field. */
  goManual() {
    const path = this.manualPath.trim();
    if (path === '') {
      return;
    }

    this.open(path);
  }

  /**
   * Whether the currently opened path is a filesystem root, for example a drive
   * letter like "C:" or the unix root "/". Roots cannot be excluded, because that
   * would exclude every process of the system, so selecting it is disabled.
   */
  get isRoot(): boolean {
    const path = this.currentPath;
    return /^[a-zA-Z]:\\?$/.test(path) || path === '/' || /^\\\\[^\\]+\\[^\\]+\\?$/.test(path);
  }

  /** Returns the currently opened folder to the caller. */
  select() {
    if (this.currentPath === '' || this.isRoot) {
      return;
    }

    this.dialogRef.close(this.currentPath);
  }

  /** Loads the drive list, keeping the error message and the manual input. */
  private loadDrives(manualPath: string) {
    this.fetch('').subscribe({
      next: (listing) => {
        this.loading = false;
        this.apply(listing, manualPath);
        this.changeDetector.markForCheck();
      },
      error: (err) => {
        this.loading = false;
        this.errorMsg = this.describeError(err);
        this.changeDetector.markForCheck();
      },
    });
  }

  private fetch(path: string) {
    const params = new HttpParams().set('path', path);

    return this.http.get<DirListing>(`${this.httpAPI}/v1/fs/dirs`, { params });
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

  private describeError(err: any): string {
    const body = err?.error;
    if (body && typeof body === 'object' && typeof body.error === 'string' && body.error !== '') {
      return body.error;
    }

    if (typeof err?.message === 'string' && err.message !== '') {
      return err.message;
    }

    if (typeof err?.status === 'number') {
      return `HTTP ${err.status}`;
    }

    return 'unknown error';
  }
}
