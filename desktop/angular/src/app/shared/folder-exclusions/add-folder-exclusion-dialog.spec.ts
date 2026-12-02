import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { SfngDialogService, SFNG_DIALOG_REF } from '@safing/ui';
import { BehaviorSubject, Subject, of } from 'rxjs';
import { ActionIndicatorService } from 'src/app/shared/action-indicator';
import { AddFolderExclusionDialog } from './add-folder-exclusion-dialog';
import { FolderExclusionError, MAX_EXCLUDE_PATHS } from './folder-exclusions.types';
import { FolderExclusionsService } from './folder-exclusions.service';

/** Test paths. The dialog never touches the filesystem, so they are only data. */
const GAMES = 'C:\\Games';
const TOOLS = 'C:\\Tools';
const GONE = 'C:\\Gone';

/** The translations the dialog needs, only the ones that are asserted here. */
const EN: Record<string, string> = {
  'common.caution': 'Caution',
  'common.cancel': 'Cancel',
  'common.close': 'Close',
  'common.delete': 'Delete',
  'dialogs.confirmDelete': 'Do you really want to delete',
  'folderExclusions.quickTitle': 'Folder exclusions',
  'folderExclusions.quickHint': 'Portmaster ignores every executable inside these folders.',
  'folderExclusions.listTitle': 'Excluded folders',
  'folderExclusions.empty': 'No folders are excluded yet.',
  'folderExclusions.loading': 'Loading...',
  'folderExclusions.browse': 'Browse...',
  'folderExclusions.addCurrent': 'Add this folder',
  'folderExclusions.add': 'Add',
  'folderExclusions.remove': 'Remove from exclusions',
  'folderExclusions.openSettings': 'Open in settings',
  'folderExclusions.manualPath': 'Or enter the path manually',
  'folderExclusions.rootForbidden': 'Whole drives cannot be excluded',
  'folderExclusions.tooMany': 'At most {{max}} folders can be excluded.',
  'folderExclusions.saveUnavailableEntry': 'The core rejected the entry {{entry}} ({{path}}).',
  'folderExclusions.alreadyExcluded': 'This folder is already excluded',
  'folderExclusions.addFailed': 'Failed to add the folder',
  'folderExclusions.removeFailed': 'Could not remove the folder.',
  'folderExclusions.notAbsolute': 'Please choose a full path to a folder.',
  'folderExclusions.errorTitle': 'Cannot open folder',
  'folderExclusions.added': 'Folder added to exclusions',
  'folderExclusions.title': 'Choose a folder',
  // the messages of the machine readable codes of the core
  'config.errors.not-exists': 'The folder {{path}} does not exist.',
  'config.errors.too-long': 'At most {{limit}} characters are allowed.',
  'config.errors.duplicate': 'The folder {{path}} is already excluded.',
};

/** Minimal replacement for the real service: no configuration is read here. */
class FakeExclusionsService {
  readonly paths$ = new BehaviorSubject<string[]>([]);

  readonly add = jasmine.createSpy('add').and.returnValue(Promise.resolve());

  readonly remove = jasmine.createSpy('remove').and.returnValue(Promise.resolve());
}

/** One confirmation that the dialog opened. */
interface Confirmation {
  options: Record<string, any>;
  answer: Subject<string>;
}

/** One folder picker that the dialog opened. */
interface Picker {
  close: jasmine.Spy;
  onClose: Subject<string | undefined>;
}

/** The dialog service of the application, reduced to what the dialog uses. */
class FakeDialogService {
  /** Whether a confirmation answers on its own or waits for the test. */
  defer = false;

  /** The answer of an immediate confirmation. */
  answer = 'yes';

  readonly confirmations: Confirmation[] = [];

  readonly pickers: Picker[] = [];

  readonly confirm = jasmine.createSpy('confirm').and.callFake((options: Record<string, any>) => {
    const confirmation: Confirmation = { options, answer: new Subject<string>() };
    this.confirmations.push(confirmation);

    return { onClose: this.defer ? confirmation.answer.asObservable() : of(this.answer) };
  });

  readonly create = jasmine.createSpy('create').and.callFake(() => {
    const picker: Picker = { close: jasmine.createSpy('picker.close'), onClose: new Subject<string | undefined>() };
    this.pickers.push(picker);

    return { onClose: picker.onClose.asObservable(), close: picker.close };
  });
}

/** The dialog reference of this dialog. */
class FakeDialogRef {
  data: Record<string, unknown> = {};

  readonly close = jasmine.createSpy('close');
}

/** The action indicator only records what it was asked to show. */
class FakeActionIndicator {
  readonly success = jasmine.createSpy('success');
  readonly error = jasmine.createSpy('error');
  readonly info = jasmine.createSpy('info');
}

describe('AddFolderExclusionDialog', () => {
  let fixture: ComponentFixture<AddFolderExclusionDialog>;
  let component: AddFolderExclusionDialog;
  let exclusions: FakeExclusionsService;
  let dialog: FakeDialogService;
  let dialogRef: FakeDialogRef;
  let indicator: FakeActionIndicator;
  let router: { navigate: jasmine.Spy };

  function setup(data: Record<string, unknown> = {}): void {
    dialogRef.data = data;
    fixture = TestBed.createComponent(AddFolderExclusionDialog);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function addButton(): HTMLButtonElement {
    return fixture.nativeElement.querySelector('button.primary');
  }

  function alerts(): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll('[role="alert"]'))
      .map((element: any) => element.textContent.trim());
  }

  function escape(): void {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  }

  it('moves the focus into the dialog, so Tab does not start on the page below', () => {
    setup();

    const input: HTMLInputElement = fixture.nativeElement.querySelector('input.chosen');
    expect(input).not.toBeNull();
    expect(document.activeElement).toBe(input);
  });

  it('traps the Tab key inside the dialog', () => {
    setup();

    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
    );
    const enabled = buttons.filter(button => !button.disabled);
    expect(enabled.length).toBeGreaterThan(1);

    // the last element of the dialog wraps around to its first element
    const first = enabled[0];
    const last = enabled[enabled.length - 1];
    last.focus();

    const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.dispatchEvent(event);

    expect(event.defaultPrevented).toBeTrue();
    expect(document.activeElement).toBe(first);
  });

  it('ignores a key that a dialog on top of it handled already', () => {
    setup();

    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    event.preventDefault();
    document.dispatchEvent(event);

    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  beforeEach(async () => {
    exclusions = new FakeExclusionsService();
    dialog = new FakeDialogService();
    dialogRef = new FakeDialogRef();
    indicator = new FakeActionIndicator();
    router = { navigate: jasmine.createSpy('navigate') };

    await TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot(), AddFolderExclusionDialog],
      providers: [
        { provide: FolderExclusionsService, useValue: exclusions },
        { provide: SfngDialogService, useValue: dialog },
        { provide: SFNG_DIALOG_REF, useValue: dialogRef },
        { provide: ActionIndicatorService, useValue: indicator },
        { provide: Router, useValue: router },
      ],
    }).compileComponents();

    const translate = TestBed.inject(TranslateService);
    translate.setDefaultLang('en');
    translate.setTranslation('en', EN);
    translate.use('en');
  });

  afterEach(() => {
    if (fixture) {
      fixture.destroy();
    }
  });

  it('shows the excluded folders of the core', () => {
    setup();

    expect(component.loading).toBeFalse();
    expect(fixture.nativeElement.querySelector('.empty').textContent)
      .toContain(EN['folderExclusions.empty']);

    exclusions.paths$.next([GAMES, TOOLS]);
    fixture.detectChanges();

    const paths = Array.from(fixture.nativeElement.querySelectorAll('.entries .path'))
      .map((element: any) => element.textContent.trim());
    expect(paths).toEqual([GAMES, TOOLS]);
  });

  it('preselects the folder that the caller passed in', () => {
    setup({ prefillPath: GAMES + '\\', title: 'folderExclusions.title' });

    expect(component.selectedPath).toBe(GAMES);
    expect(component.titleKey).toBe('folderExclusions.title');
    expect(addButton().disabled).toBeFalse();
  });

  it('offers no add button action without a selected folder', () => {
    setup();

    expect(addButton().disabled).toBeTrue();

    component.manualPath = GAMES;
    component.applyManualPath();
    fixture.detectChanges();

    expect(component.selectedPath).toBe(GAMES);
    expect(addButton().disabled).toBeFalse();
  });

  it('explains why a whole drive is rejected instead of failing silently', () => {
    setup();

    component.manualPath = 'C:\\';
    component.applyManualPath();
    fixture.detectChanges();

    expect(component.rootSelected).toBeTrue();
    expect(alerts()).toContain(EN['folderExclusions.rootForbidden']);
    expect(addButton().disabled).toBeTrue();
  });

  it('explains the limit of the core before the request fails', () => {
    setup();

    const full = Array.from({ length: MAX_EXCLUDE_PATHS }, (_, index) => 'C:\\Dir' + index);
    exclusions.paths$.next(full);
    component.selectedPath = GAMES;
    fixture.detectChanges();

    expect(component.limitReached).toBeTrue();
    expect(alerts()).toContain('At most 64 folders can be excluded.');
    expect(addButton().disabled).toBeTrue();
  });

  it('translates the duplicate error of the service', async () => {
    setup();
    component.selectedPath = GAMES;
    exclusions.add.and.returnValue(Promise.reject(new FolderExclusionError('duplicate', 'already in the list')));

    await component.addCurrent();
    fixture.detectChanges();

    expect(component.errorKey).toBe('folderExclusions.alreadyExcluded');
    expect(alerts()).toContain(EN['folderExclusions.alreadyExcluded']);
    expect(indicator.error).toHaveBeenCalledWith(EN['folderExclusions.alreadyExcluded'], '');
  });

  it('translates the too many error of the core with the limit as parameter', async () => {
    setup();
    component.selectedPath = GAMES;
    exclusions.add.and.returnValue(Promise.reject(
      new FolderExclusionError('tooMany', 'too many folders: at most 64 folders may be excluded'),
    ));

    await component.addCurrent();
    fixture.detectChanges();

    expect(component.errorKey).toBe('folderExclusions.tooMany');
    expect(component.errorParams).toEqual({ max: MAX_EXCLUDE_PATHS });
    expect(alerts()).toContain('At most 64 folders can be excluded.');
  });

  it('names the entry that the core rejected', async () => {
    setup();
    component.selectedPath = GAMES;
    exclusions.add.and.returnValue(Promise.reject(
      new FolderExclusionError('unavailablePath', 'folder does not exist', GONE, 3),
    ));

    await component.addCurrent();
    fixture.detectChanges();

    expect(component.errorKey).toBe('folderExclusions.saveUnavailableEntry');
    expect(alerts()).toContain('The core rejected the entry 3 (C:\\Gone).');
    // the translated message explains the error, so no english detail is shown
    expect(indicator.error).toHaveBeenCalledWith('The core rejected the entry 3 (C:\\Gone).', '');
  });

  it('translates the code of the core instead of its english text', async () => {
    setup();
    component.selectedPath = GAMES;
    exclusions.add.and.returnValue(Promise.reject(new FolderExclusionError(
      'unavailablePath',
      'folder does not exist',
      GONE,
      3,
      { coreCode: 'not-exists' },
    )));

    await component.addCurrent();
    fixture.detectChanges();

    expect(component.errorKey).toBe('config.errors.not-exists');
    expect(component.errorParams).toEqual({ entry: 3, path: GONE });
    expect(alerts()).toContain('The folder ' + GONE + ' does not exist.');
    // the translated message explains the error, so no english detail is shown
    expect(indicator.error).toHaveBeenCalledWith('The folder ' + GONE + ' does not exist.', '');
  });

  it('uses the limit that the core reported for a limit code', async () => {
    setup();
    component.selectedPath = GAMES;
    exclusions.add.and.returnValue(Promise.reject(new FolderExclusionError(
      'saveFailed',
      'path is too long',
      undefined,
      undefined,
      { coreCode: 'too-long', limit: 128 },
    )));

    await component.addCurrent();
    fixture.detectChanges();

    expect(component.errorKey).toBe('config.errors.too-long');
    expect(component.errorParams).toEqual({ limit: 128 });
    expect(alerts()).toContain('At most 128 characters are allowed.');
  });

  it('falls back to the reason of the service when a parameter is missing', async () => {
    setup();
    component.selectedPath = GAMES;
    exclusions.add.and.returnValue(Promise.reject(new FolderExclusionError(
      'unavailablePath',
      'folder does not exist',
      undefined,
      undefined,
      { coreCode: 'not-exists' },
    )));

    await component.addCurrent();
    fixture.detectChanges();

    // "{{path}}" must not reach the user, so the reason without the code is used
    expect(component.errorKey).toBe('folderExclusions.saveUnavailableEntry');
    expect(alerts()).toContain('The core rejected the entry 1 ().');
  });

  it('keeps the raw text of an untranslatable error as the detail only', async () => {
    setup();
    component.selectedPath = GAMES;
    exclusions.add.and.returnValue(Promise.reject(new FolderExclusionError('saveFailed', 'the core is busy')));

    await component.addCurrent();
    fixture.detectChanges();

    expect(component.errorKey).toBe('folderExclusions.addFailed');
    expect(alerts()).toContain(EN['folderExclusions.addFailed']);
    expect(indicator.error).toHaveBeenCalledWith(EN['folderExclusions.addFailed'], 'the core is busy');
  });

  it('ignores a second click while the request is in flight', async () => {
    setup();
    component.selectedPath = GAMES;

    let resolveAdd: () => void = () => undefined;
    exclusions.add.and.returnValue(new Promise<void>(resolve => (resolveAdd = resolve)));

    const first = component.addCurrent();
    expect(component.busy).toBeTrue();

    await component.addCurrent();
    expect(exclusions.add).toHaveBeenCalledTimes(1);

    resolveAdd();
    await first;
    expect(component.busy).toBeFalse();
  });

  it('removes a folder only after the confirmation', () => {
    setup();
    dialog.answer = 'no';

    component.confirmRemove(GAMES);

    expect(dialog.confirmations.length).toBe(1);
    expect(dialog.confirmations[0].options['header']).toBe(EN['folderExclusions.listTitle']);
    expect(exclusions.remove).not.toHaveBeenCalled();

    dialog.answer = 'yes';
    component.confirmRemove(GAMES);

    expect(exclusions.remove).toHaveBeenCalledOnceWith(GAMES);
  });

  it('closes the folder picker on escape before the dialog', () => {
    setup();
    component.browse();

    expect(dialog.pickers.length).toBe(1);

    escape();

    expect(dialog.pickers[0].close).toHaveBeenCalledTimes(1);
    expect(dialogRef.close).not.toHaveBeenCalled();

    escape();

    expect(dialogRef.close).toHaveBeenCalledTimes(1);
  });

  it('closes the dialog on escape when no picker is open', () => {
    setup();

    escape();

    expect(dialogRef.close).toHaveBeenCalledTimes(1);
  });

  it('leaves escape to the confirmation dialog while it is open', () => {
    setup();
    dialog.defer = true;

    component.confirmRemove(GAMES);
    escape();

    expect(dialogRef.close).not.toHaveBeenCalled();
  });

  it('uses the folder that the picker returns', () => {
    setup();
    component.browse();

    dialog.pickers[0].onClose.next(GAMES + '\\');
    fixture.detectChanges();

    expect(component.selectedPath).toBe(GAMES);

    // an empty answer of the picker keeps the previous selection
    component.browse();
    dialog.pickers[1].onClose.next(undefined);

    expect(component.selectedPath).toBe(GAMES);
  });

  it('opens the settings page of the excluded folders', () => {
    setup();

    component.openSettings();

    expect(dialogRef.close).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith(['/', 'settings'], {
      queryParams: { setting: 'filter/excludePaths' },
    });
  });
});
