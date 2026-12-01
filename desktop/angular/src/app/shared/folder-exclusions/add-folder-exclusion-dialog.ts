import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  TrackByFunction,
  inject,
} from '@angular/core';
import { Router } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { SFNG_DIALOG_REF, SfngDialogRef, SfngDialogService } from '@safing/ui';
import { Subject, take, takeUntil } from 'rxjs';
import { ActionIndicatorService } from 'src/app/shared/action-indicator';
import { DirBrowserComponent } from 'src/app/shared/config/dir-browser/dir-browser.component';
import {
  AddFolderExclusionDialogData,
  FOLDER_EXCLUSIONS_SETTING_KEY,
  FolderExclusionError,
} from './folder-exclusions.types';
import {
  FolderExclusionsService,
  errorMessage,
  isRootPath,
  normalizeExclusionPath,
} from './folder-exclusions.service';

/** Whether an error happened while adding or while removing a folder. */
type ErrorAction = 'add' | 'remove';

/**
 * AddFolderExclusionDialog is a shortcut to the "filter/excludePaths" option:
 * it shows the folders that are excluded already, offers a nested folder
 * picker (the {@link DirBrowserComponent}) and writes the value directly to the
 * configuration of the core.
 *
 * It is opened from the "all applications" overview, from the header menu of a
 * single application and from the app menu of the connection prompts.
 *
 * The dialog is always opened with "autoclose: false": the folder picker is a
 * nested dialog and the outside-click dispatcher of the CDK would otherwise
 * close the picker and this dialog at the same time. Instead the dialog closes
 * via its buttons and the Escape key (see onDocumentKeydown).
 */
@Component({
  selector: 'app-add-folder-exclusion-dialog',
  standalone: true,
  imports: [CommonModule, TranslateModule],
  templateUrl: './add-folder-exclusion-dialog.html',
  styleUrls: ['./add-folder-exclusion-dialog.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddFolderExclusionDialog implements OnInit, OnDestroy {
  private readonly exclusions = inject(FolderExclusionsService);
  private readonly dialog = inject(SfngDialogService);
  private readonly router = inject(Router);
  private readonly actionIndicator = inject(ActionIndicatorService);
  private readonly translate = inject(TranslateService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();

  /** Reference to the dialog so the template can close it. */
  readonly dialogRef: SfngDialogRef<AddFolderExclusionDialog, string, AddFolderExclusionDialogData> =
    inject(SFNG_DIALOG_REF);

  /**
   * Translation key of the dialog title. It is rendered through the translate
   * pipe so that a language change is applied without reopening the dialog.
   */
  titleKey = 'folderExclusions.quickTitle';

  /** All folders that are currently excluded. */
  paths: string[] = [];

  /** Whether the excluded folders are still loading. */
  loading = true;

  /** The folder that the "add" button adds to the exclusions. */
  selectedPath = '';

  /** Whether a request of the dialog is currently in flight. */
  busy = false;

  /** Translation key of the last failed request, empty if there is none. */
  errorKey = '';

  /** The path typed into the manual input of this dialog. */
  manualPath = '';

  /** Translation key of the message that explains why a root is rejected. */
  readonly rootErrorKey = 'folderExclusions.rootForbidden';

  /**
   * Whether the currently selected folder is a filesystem root. Roots can not
   * be excluded, they are rejected with a visible message in the dialog.
   */
  get rootSelected(): boolean {
    return this.selectedPath !== '' && isRootPath(this.selectedPath);
  }

  /** Whether the nested folder picker is currently open. */
  private pickerOpen = false;

  /** Closes the currently open folder picker. */
  private closePicker: (() => void) | null = null;

  /** Whether a confirmation dialog is currently open on top of this dialog. */
  private confirmOpen = false;

  ngOnInit(): void {
    const data: AddFolderExclusionDialogData = this.dialogRef.data ?? {};

    this.titleKey = data.title ?? 'folderExclusions.quickTitle';
    this.selectedPath = normalizeExclusionPath(data.prefillPath);
    this.manualPath = this.selectedPath;

    this.exclusions.paths$
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: paths => {
          this.paths = paths;
          this.loading = false;
          this.cdr.markForCheck();
        },
        error: () => {
          // do not leave the dialog in its loading state if the core is gone
          this.loading = false;
          this.errorKey = 'folderExclusions.errorTitle';
          this.cdr.markForCheck();
        },
      });
  }

  ngOnDestroy(): void {
    // a nested picker is a separate overlay and would survive this dialog
    this.closePicker?.();
    this.closePicker = null;
    this.pickerOpen = false;

    this.destroy$.next();
    this.destroy$.complete();
  }

  /**
   * Closes the folder picker (if it is open) or this dialog on Escape.
   *
   * The dialog is opened with "autoclose: false", so the CDK keyboard
   * dispatcher does not close it on its own.
   */
  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape') {
      return;
    }

    // the confirmation dialog has the focus and closes itself
    if (this.confirmOpen) {
      return;
    }

    if (this.pickerOpen) {
      const closePicker = this.closePicker;
      this.pickerOpen = false;
      this.closePicker = null;
      closePicker?.();
      return;
    }

    this.dialogRef.close();
  }

  /** Tracks excluded folders by their path. */
  readonly trackByPath: TrackByFunction<string> = (_: number, path: string) => path;

  /** Opens the folder picker and remembers the chosen folder. */
  browse(): void {
    if (this.pickerOpen) {
      return;
    }

    const ref = this.dialog.create(DirBrowserComponent, {
      data: { path: this.selectedPath },
      // like in the settings page the picker only closes through its own
      // buttons: an outside click must not destroy the picker and this dialog
      autoclose: false,
      backdrop: 'light',
    });

    this.pickerOpen = true;
    this.closePicker = () => ref.close();

    ref.onClose
      .pipe(take(1), takeUntil(this.destroy$))
      .subscribe(path => {
        this.pickerOpen = false;
        this.closePicker = null;

        if (!path) {
          return;
        }

        this.selectPath(normalizeExclusionPath(path));
      });
  }

  /** Keeps the manual input of the dialog in sync with its model. */
  onManualPathInput(event: Event): void {
    this.manualPath = (event.target as HTMLInputElement).value;
  }

  /** Uses the manually typed path as the folder that should be excluded. */
  applyManualPath(): void {
    const path = normalizeExclusionPath(this.manualPath);
    if (path === '') {
      return;
    }

    this.selectPath(path);
  }

  /** Selects the given folder and clears a previous error message. */
  private selectPath(path: string): void {
    this.selectedPath = path;
    this.manualPath = path;
    this.errorKey = '';
    this.cdr.markForCheck();
  }

  /** Adds the currently selected folder to the exclusions. */
  async addCurrent(): Promise<void> {
    if (this.busy || this.selectedPath === '') {
      return;
    }

    // a whole drive must never be written: it would exclude every program
    if (this.rootSelected) {
      this.errorKey = this.rootErrorKey;
      this.cdr.markForCheck();
      return;
    }

    this.busy = true;
    this.errorKey = '';
    this.cdr.markForCheck();

    try {
      await this.exclusions.add(this.selectedPath);

      this.actionIndicator.success(
        this.translate.instant('folderExclusions.added'),
        this.selectedPath,
      );

      // the folder is selected for adding, not for browsing again
      this.selectedPath = '';
    } catch (err) {
      this.errorKey = this.errorTitleKey(err, 'add');
      this.actionIndicator.error(
        this.translate.instant(this.errorKey),
        errorMessage(err),
      );
    } finally {
      this.busy = false;
      this.cdr.markForCheck();
    }
  }

  /** Asks for confirmation before the folder is removed from the exclusions. */
  confirmRemove(path: string): void {
    if (this.busy || this.confirmOpen) {
      return;
    }

    this.confirmOpen = true;

    const ref = this.dialog.confirm({
      header: this.translate.instant('folderExclusions.listTitle'),
      caption: this.translate.instant('common.caution'),
      message: this.translate.instant('dialogs.confirmDelete') + ' ' + path,
      canCancel: true,
      buttons: [
        {
          id: 'no',
          text: this.translate.instant('common.cancel'),
          class: 'outline',
        },
        {
          id: 'yes',
          text: this.translate.instant('common.delete'),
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

        void this.removeEntry(path);
      });
  }

  /** Removes the given folder from the exclusions again. */
  async removeEntry(path: string): Promise<void> {
    if (this.busy) {
      return;
    }

    this.busy = true;
    this.errorKey = '';
    this.cdr.markForCheck();

    try {
      await this.exclusions.remove(path);
    } catch (err) {
      this.errorKey = this.errorTitleKey(err, 'remove');
      this.actionIndicator.error(
        this.translate.instant(this.errorKey),
        errorMessage(err),
      );
    } finally {
      this.busy = false;
      this.cdr.markForCheck();
    }
  }

  /** Closes the dialog and opens the matching option in the settings page. */
  openSettings(): void {
    this.dialogRef.close();

    this.router.navigate(['/', 'settings'], {
      queryParams: { setting: FOLDER_EXCLUSIONS_SETTING_KEY },
    });
  }

  /**
   * Returns the translation key that matches the error code. The technical
   * message of the error is only shown as the detail of the notification.
   */
  private errorTitleKey(err: unknown, action: ErrorAction): string {
    if (FolderExclusionError.is(err)) {
      switch (err.code) {
        case 'emptyPath':
        case 'notAbsolute':
          return 'folderExclusions.notAbsolute';
        case 'rootPath':
          return 'folderExclusions.rootForbidden';
        case 'duplicate':
          return 'folderExclusions.alreadyExcluded';
        default:
          break;
      }
    }

    return action === 'remove'
      ? 'folderExclusions.removeFailed'
      : 'folderExclusions.addFailed';
  }
}
