import {
  coreValidationErrorKey,
  hasRequiredCoreParams,
  stripValidationCodeTag,
  CoreValidationErrorCode,
} from '../config/validation-error';
import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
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
  MAX_EXCLUDE_PATHS,
  FOLDER_EXCLUSIONS_SETTING_KEY,
  FolderExclusionError,
} from './folder-exclusions.types';
import {
  FolderExclusionsService,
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
export class AddFolderExclusionDialog implements OnInit, OnDestroy, AfterViewInit {
  private readonly exclusions = inject(FolderExclusionsService);
  private readonly dialog = inject(SfngDialogService);
  private readonly router = inject(Router);
  private readonly actionIndicator = inject(ActionIndicatorService);
  private readonly translate = inject(TranslateService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy$ = new Subject<void>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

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

  /** Parameters for the translation of the error message. */
  errorParams: Record<string, unknown> = {};

  /** The maximum number of folders that the core accepts. */
  readonly maxPaths = MAX_EXCLUDE_PATHS;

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

  /**
   * Whether the list is full. The core rejects every further folder, so the
   * dialog explains the limit instead of letting the request fail.
   */
  get limitReached(): boolean {
    return this.paths.length >= MAX_EXCLUDE_PATHS;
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
          this.errorParams = {};
          this.cdr.markForCheck();
        },
      });
  }

  ngAfterViewInit(): void {
    this.focusInitialElement();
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
    // A dialog on top of this one (the folder picker or a confirmation) handled
    // the key already and keeps the focus: this dialog must not act again.
    if (event.defaultPrevented || this.confirmOpen) {
      return;
    }

    // The folder picker is a dialog of its own: it traps the focus itself, so
    // only the Escape that closes it is handled here.
    if (this.pickerOpen) {
      if (event.key !== 'Escape') {
        return;
      }

      const closePicker = this.closePicker;
      this.pickerOpen = false;
      this.closePicker = null;
      closePicker?.();
      return;
    }

    if (event.key === 'Tab') {
      this.trapFocus(event);
      return;
    }

    if (event.key !== 'Escape') {
      return;
    }

    this.dialogRef.close();
  }

  /**
   * Moves the focus into the dialog: the dialog container of "@safing/ui" does
   * not focus its content, so the keyboard would start in the page below.
   */
  private focusInitialElement(): void {
    const input = this.host.nativeElement.querySelector<HTMLInputElement>('input.chosen');
    const target = input ?? this.focusableElements()[0];

    target?.focus();
  }

  /** All elements of the dialog that can receive the focus. */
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
   * A minimal focus trap: the dialog container of "@safing/ui" has no focus trap
   * of its own, so Tab is kept inside the dialog here.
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
    this.errorParams = {};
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

    if (this.limitReached) {
      this.errorKey = 'folderExclusions.tooMany';
      this.errorParams = { max: MAX_EXCLUDE_PATHS };
      this.cdr.markForCheck();
      return;
    }

    this.busy = true;
    this.errorKey = '';
    this.errorParams = {};
    this.cdr.markForCheck();

    try {
      await this.exclusions.add(this.selectedPath);

      this.actionIndicator.success(
        this.translate.instant('folderExclusions.added'),
        this.selectedPath,
      );

      // The folder is added already: keeping the selection would make a second
      // "Add" fail as a duplicate, so the selection and the manual input are
      // cleared.
      this.selectedPath = '';
      this.manualPath = '';
    } catch (err) {
      this.showError(err, 'add');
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
    this.errorParams = {};
    this.cdr.markForCheck();

    try {
      await this.exclusions.remove(path);
    } catch (err) {
      this.showError(err, 'remove');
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
   * Returns the translation key that matches the reason of the service. This is
   * the fallback for errors that the dialog can not translate by their code.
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
        case 'tooMany':
          return 'folderExclusions.tooMany';
        case 'unavailablePath':
          return 'folderExclusions.saveUnavailableEntry';
        default:
          break;
      }
    }

    return action === 'remove'
      ? 'folderExclusions.removeFailed'
      : 'folderExclusions.addFailed';
  }

  /**
   * Shows the localized message of the given error. The raw text of the core is
   * only used for errors that the dialog can not translate: the validation
   * errors of the core are explained with the entry they belong to.
   */
  private showError(err: unknown, action: ErrorAction): void {
    const coreCode = this.coreErrorCode(err);
    const coreParams = this.coreParamsFor(err);

    // A validation error of the core carries a machine readable code, which is
    // translated with the "config.errors." keys: the English text of the core
    // never reaches the user. A code is only used when all parameters that its
    // message needs are known, otherwise the reason without the code is shown.
    let translatedByCode = false;
    if (coreCode !== undefined && hasRequiredCoreParams(coreCode, coreParams)) {
      translatedByCode = true;
      this.errorKey = coreValidationErrorKey(coreCode);
      this.errorParams = coreParams;
    } else {
      this.errorKey = this.errorTitleKey(err, action);
      this.errorParams = this.errorParamsFor(err);
    }

    this.cdr.markForCheck();

    this.actionIndicator.error(
      this.translate.instant(this.errorKey, this.errorParams),
      this.errorDetailFor(err, translatedByCode),
    );
  }

  /**
   * Returns the code of the validation error of the core, if the error has one.
   * Only codes are used that the dialog can explain: a code without its
   * parameters would show a placeholder instead of a message.
   */
  private coreErrorCode(err: unknown): CoreValidationErrorCode | undefined {
    if (!FolderExclusionError.is(err) || err.coreCode === undefined) {
      return undefined;
    }

    return err.coreCode;
  }

  /**
   * Returns the parameters of the machine readable code of the core, as the core
   * sent them (see base/config/errcode.go). "entry" and "path" are used by most
   * codes, "limit" by the codes about a limit.
   */
  private coreParamsFor(err: unknown): Record<string, unknown> {
    if (!FolderExclusionError.is(err) || err.coreCode === undefined) {
      return {};
    }

    const params: Record<string, unknown> = {};
    if (err.entry !== undefined) {
      params['entry'] = err.entry;
    }
    if (err.path !== undefined && err.path !== '') {
      params['path'] = err.path;
    }
    if (err.coreCode === 'too-many') {
      params['limit'] = err.limit ?? MAX_EXCLUDE_PATHS;
    } else if (err.limit !== undefined) {
      params['limit'] = err.limit;
    }

    return params;
  }

  /** Returns the parameters that the translated reason of the service needs. */
  private errorParamsFor(err: unknown): Record<string, unknown> {
    if (!FolderExclusionError.is(err)) {
      return {};
    }

    switch (err.code) {
      case 'tooMany':
        return { max: MAX_EXCLUDE_PATHS };
      case 'unavailablePath':
        return { entry: err.entry ?? 1, path: err.path ?? '' };
      default:
        return {};
    }
  }

  /**
   * Returns the technical text of the error, or an empty string if the message
   * of the dialog already explains it.
   */
  private errorDetailFor(err: unknown, translatedByCode: boolean): string {
    if (!FolderExclusionError.is(err)) {
      return '';
    }

    // The translated message of a code already explains the problem, so the
    // English text of the core is not repeated next to it.
    if (translatedByCode) {
      return '';
    }

    switch (err.code) {
      case 'readFailed':
      case 'saveFailed':
        // The code tag of the core is not part of the message that is shown.
        return stripValidationCodeTag(err.message);
      default:
        return '';
    }
  }

}
