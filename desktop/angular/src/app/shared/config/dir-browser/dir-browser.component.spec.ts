import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { PORTMASTER_HTTP_API_ENDPOINT } from '@safing/portmaster-api';
import { SFNG_DIALOG_REF } from '@safing/ui';
import { DirBrowserComponent, DirBrowserData, DirListing } from './dir-browser.component';
import { DirBrowserModule } from './dir-browser.module';

const API_BASE = 'http://127.0.0.1:817/api';
const DIRS_URL = API_BASE + '/v1/fs/dirs';

/**
 * Dictionary for the keys of the picker. Without it ngx-translate returns the
 * key itself and the tests could not tell a localized message from a raw one.
 */
const EN = {
  common: {
    close: 'Close',
    cancel: 'Cancel',
  },
  folderExclusions: {
    title: 'Choose a folder',
    select: 'Select this folder',
    up: 'Up',
    refresh: 'Refresh',
    manualPath: 'Or enter the path manually',
    add: 'Add',
    emptyFolder: 'This folder has no subfolders.',
    loading: 'Loading…',
    drives: 'Drives',
    rootHint: 'A whole drive cannot be excluded.',
    truncated: 'Showing the first 500 folders only.',
    errorTitle: 'Cannot open folder',
    currentPath: 'Current folder',
    errorDetails: 'Technical details',
    errorCannotAccess: 'The folder cannot be opened: {{path}}',
    errorNotDirectory: 'This is not a folder: {{path}}',
    errorUnreachable: 'The Portmaster service is not reachable.',
    errorGeneric: 'The folder could not be loaded (HTTP {{status}}).',
  },
  // the messages of the machine readable codes of the core
  config: {
    errors: {
      'not-exists': 'The folder {{path}} does not exist.',
      'not-absolute': '{{path}} is not an absolute path.',
    },
  },
};

/** Stand-in for the dialog reference the picker is opened with. */
class FakeDialogRef {
  data: DirBrowserData = { path: '' };

  /** Every value the picker handed back through close(). */
  readonly closed: Array<string | null | undefined> = [];

  /** True as soon as the picker closed itself. */
  get isClosed(): boolean {
    return this.closed.length > 0;
  }

  close(value?: string | null): void {
    this.closed.push(value);
  }
}

/** A directory listing as the core returns it. */
function listing(path: string, parent: string, dirs: string[] = []): DirListing {
  return {
    path,
    parent,
    dirs: dirs.map(name => ({ name, path: path + '\\' + name })),
  };
}

/** The answer for an empty "path": the list of drives. */
function drives(): DirListing {
  return {
    dirs: [
      { name: 'C:', path: 'C:\\' },
      { name: 'D:', path: 'D:\\' },
    ],
  };
}

describe('DirBrowserComponent', () => {
  let fixture: ComponentFixture<DirBrowserComponent>;
  let component: DirBrowserComponent;
  let httpMock: HttpTestingController;
  let dialogRef: FakeDialogRef;

  beforeEach(async () => {
    dialogRef = new FakeDialogRef();

    await TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, TranslateModule.forRoot(), DirBrowserModule],
      providers: [
        { provide: PORTMASTER_HTTP_API_ENDPOINT, useValue: API_BASE },
        { provide: SFNG_DIALOG_REF, useValue: dialogRef },
      ],
    }).compileComponents();

    const translate = TestBed.inject(TranslateService);
    translate.setDefaultLang('en');
    translate.setTranslation('en', EN);
    translate.use('en');

    fixture = TestBed.createComponent(DirBrowserComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    // tests that do not look at the initial drive list leave its request open
    for (const request of httpMock.match(request => request.url === DIRS_URL && request.params.get('path') === '')) {
      if (!request.cancelled) {
        request.flush(drives());
      }
    }

    httpMock.verify({ ignoreCancelled: true });
  });

  /** Answers the request for the initial folder (the drive list). */
  function flushDrives(): void {
    httpMock.expectOne(request => request.url === DIRS_URL && request.params.get('path') === '')
      .flush(drives());
    fixture.detectChanges();
  }

  /** Opens the given folder and answers the request right away. */
  function openAndFlush(path: string, parent = ''): void {
    component.open(path);
    httpMock.expectOne(request => request.url === DIRS_URL && request.params.get('path') === path)
      .flush(listing(path, parent, ['Sub']));
    fixture.detectChanges();
  }

  /** All buttons of the footer ("select" and "cancel"). */
  function actionButtons(): HTMLButtonElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('.actions button'));
  }

  it('opens the starting folder and shows its contents', () => {
    expect(component.currentPath).toBe('');

    flushDrives();
    expect(component.listing.dirs.length).toBe(2);

    openAndFlush('C:\\Games', 'C:\\');
    expect(component.currentPath).toBe('C:\\Games');
    expect(component.listing.dirs.map(dir => dir.name)).toEqual(['Sub']);
  });

  describe('race conditions', () => {
    it('hands back the folder that was opened last, even if its answer arrives first', () => {
      flushDrives();

      component.open('C:\\Slow');
      component.open('C:\\Fast');

      const requests = httpMock.match(request => request.url === DIRS_URL);
      expect(requests.length).toBe(2);

      // the outdated request is cancelled by the newer one, so it cannot come
      // back later and overwrite the folder that is shown now
      expect(requests[0].cancelled).toBeTrue();
      expect(requests[1].cancelled).toBeFalse();

      requests[1].flush(listing('C:\\Fast', 'C:\\'));
      fixture.detectChanges();

      expect(component.currentPath).toBe('C:\\Fast');

      component.select();
      expect(dialogRef.closed).toEqual(['C:\\Fast']);
    });

    it('does not report a folder while a newer one is still loading', () => {
      flushDrives();
      openAndFlush('C:\\Games', 'C:\\');

      // the user clicks "select" while the next folder is still loading
      component.open('C:\\Tools');
      component.select();

      // handing back the previous folder would exclude the wrong one
      expect(dialogRef.closed).toEqual([]);

      httpMock.expectOne(request => request.params.get('path') === 'C:\\Tools')
        .flush(listing('C:\\Tools', 'C:\\'));
      fixture.detectChanges();

      component.select();
      expect(dialogRef.closed).toEqual(['C:\\Tools']);
    });

    it('ignores answers that arrive after the picker was closed', () => {
      flushDrives();

      component.open('C:\\Slow');
      const request = httpMock.expectOne(request => request.params.get('path') === 'C:\\Slow');

      fixture.destroy();

      // the request belongs to the destroyed picker, so it is cancelled
      expect(request.cancelled).toBeTrue();

      let answered = true;
      try {
        request.flush(listing('C:\\Slow', 'C:\\'));
      } catch {
        // a cancelled request cannot answer any more, which is the point
        answered = false;
      }

      expect(answered).toBeFalse();
      expect(component.currentPath).toBe('');
    });
  });

  describe('closing the picker', () => {
    it('closes on a real, labelled button instead of a bare icon', () => {
      const closeButton = fixture.debugElement.query(By.css('header button'));

      expect(closeButton).toBeTruthy();
      expect(closeButton.nativeElement.getAttribute('aria-label')).toBe('Close');

      closeButton.nativeElement.click();
      expect(dialogRef.closed.length).toBe(1);
    });

    it('closes on Escape', () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

      expect(dialogRef.closed.length).toBe(1);
    });

    it('offers a cancel button next to the select button', () => {
      const buttons = actionButtons();
      const cancel = buttons.find(button => (button.textContent ?? '').trim() === 'Cancel');

      expect(cancel).toBeDefined();
      cancel?.click();
      expect(dialogRef.closed.length).toBe(1);
    });

    it('does not close twice on Escape', () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

      expect(dialogRef.closed.length).toBe(1);
    });
  });

  describe('keyboard navigation', () => {
    it('moves the focus into the picker when it opens', () => {
      expect(fixture.nativeElement.contains(document.activeElement)).toBeTrue();
    });

    it('keeps the focus inside the picker when Tab would leave it', () => {
      const outside = document.createElement('button');
      document.body.appendChild(outside);

      try {
        outside.focus();
        expect(document.activeElement).toBe(outside);

        const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
        document.dispatchEvent(event);

        expect(fixture.nativeElement.contains(document.activeElement)).toBeTrue();
        expect(event.defaultPrevented).toBeTrue();
      } finally {
        outside.remove();
      }
    });

    it('labels the current path so a screen reader can announce it', () => {
      const input = fixture.nativeElement.querySelector('.toolbar input.current-path');

      expect(input).toBeTruthy();
      expect(input.getAttribute('aria-label')).toBe('Current folder');
    });

    it('announces loading and errors', () => {
      flushDrives();
      component.open('C:\\Games');
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.listing [role="status"]')).toBeTruthy();

      httpMock.expectOne(request => request.params.get('path') === 'C:\\Games')
        .flush({ error: 'cannot access path: no such file' });
      // a rejected folder falls back to the drive list, the message arrives
      // together with the fallback
      httpMock.expectOne(request => request.params.get('path') === '').flush(drives());
      fixture.detectChanges();

      const alert = fixture.nativeElement.querySelector('.error[role="alert"]');
      expect(alert).toBeTruthy();
      expect(alert.textContent).toContain('The folder cannot be opened: C:\\Games');
    });
  });

  describe('root detection', () => {
    const roots = ['C:', 'C:\\', '/', '\\\\', '\\\\server\\share', '\\\\?\\C:\\', '\\\\?\\UNC\\server\\share'];
    const folders = ['C:\\Games', '/home/user', '\\\\server\\share\\folder', '\\\\?\\C:\\Games', ''];

    it('refuses to select a filesystem root', () => {
      flushDrives();

      for (const root of roots) {
        openAndFlush(root, '');
        expect(component.isRoot).withContext(root).toBeTrue();

        component.select();
        expect(dialogRef.closed).withContext(root).toEqual([]);
      }
    });

    it('treats folders below a root as selectable', () => {
      flushDrives();

      for (const folder of folders) {
        openAndFlush(folder, 'C:\\');
        expect(component.isRoot).withContext(folder).toBeFalse();
      }
    });
  });

  describe('errors', () => {
    it('falls back to the drive list and keeps the localized message', () => {
      flushDrives();

      component.open('C:\\Missing');
      httpMock.expectOne(request => request.params.get('path') === 'C:\\Missing')
        .flush({ error: 'cannot access path: no such file' });

      // the fallback request is made by the same chain: a late answer can not
      // overwrite the drive list any more
      const fallback = httpMock.expectOne(request => request.params.get('path') === '');
      fallback.flush(drives());
      fixture.detectChanges();

      expect(component.currentPath).toBe('');
      expect(component.listing.dirs.length).toBe(2);
      expect(component.errorMsg).toBe('The folder cannot be opened: C:\\Missing');
      expect(component.errorDetail).toContain('cannot access path');
      expect(component.manualPath).toBe('C:\\Missing');
    });

    it('shows a localized message when the core is not reachable', () => {
      flushDrives();

      component.open('C:\\Games');
      httpMock.expectOne(request => request.params.get('path') === 'C:\\Games')
        .error(new ProgressEvent('error'));
      fixture.detectChanges();

      expect(component.errorMsg).toBe('The Portmaster service is not reachable.');
      // the raw "Http failure response for http://..." text is not shown
      expect(component.errorMsg).not.toContain('http://');
    });

    it('does not show the raw http status text as the message', () => {
      flushDrives();

      component.open('C:\\Games');
      httpMock.expectOne(request => request.params.get('path') === 'C:\\Games')
        .flush({ error: 'internal error' }, { status: 500, statusText: 'Internal Server Error' });
      fixture.detectChanges();

      expect(component.errorMsg).toBe('The folder could not be loaded (HTTP 500).');
    });

    it('keeps the message translated when the language changes', () => {
      flushDrives();

      component.open('C:\\Games');
      httpMock.expectOne(request => request.params.get('path') === 'C:\\Games')
        .error(new ProgressEvent('error'));
      fixture.detectChanges();

      const message = () => fixture.nativeElement.querySelector('.error span').textContent.trim();
      expect(message()).toBe('The Portmaster service is not reachable.');

      // the message is stored as a key and translated by the template, so a new
      // language applies without repeating the request
      const translate = TestBed.inject(TranslateService);
      translate.setTranslation('de', {
        folderExclusions: { errorUnreachable: 'Der Portmaster-Dienst ist nicht erreichbar.' },
      });
      translate.use('de');
      fixture.detectChanges();

      expect(message()).toBe('Der Portmaster-Dienst ist nicht erreichbar.');
    });
  });

  describe('selection', () => {
    it('does not hand back an empty path', () => {
      flushDrives();

      component.select();
      expect(dialogRef.closed).toEqual([]);
    });

    it('continues from the folder that was typed manually', () => {
      flushDrives();

      component.manualPath = 'C:\\Typed';
      component.goManual();
      httpMock.expectOne(request => request.params.get('path') === 'C:\\Typed')
        .flush(listing('C:\\Typed', 'C:\\'));
      fixture.detectChanges();

      expect(component.currentPath).toBe('C:\\Typed');
    });
  });
});
