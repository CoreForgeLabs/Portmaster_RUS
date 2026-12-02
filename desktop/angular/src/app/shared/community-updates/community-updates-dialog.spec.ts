import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ConfigService, PORTMASTER_HTTP_API_ENDPOINT } from '@safing/portmaster-api';
import { SfngDialogService, SFNG_DIALOG_REF } from '@safing/ui';
import { Observable, Subject, of } from 'rxjs';
import { ActionIndicatorService } from 'src/app/shared/action-indicator';
import { CommunityUpdatesDialog } from './community-updates-dialog';
import { CommunityUpdateStatus } from './community-updates.types';

const API_BASE = 'http://127.0.0.1:817/api';

/** The translations the dialog needs, only the ones that are asserted here. */
const EN: Record<string, string> = {
  'common.caution': 'Caution',
  'common.cancel': 'Cancel',
  'common.close': 'Close',
  'config.core/updateChannel.name': 'Update channel',
  'configValues.community': 'Community',
  'configValues.official': 'Official',
  'configValues.off': 'Off',
  'updates.title': 'Community updates',
  'updates.currentVersion': 'Installed version',
  'updates.availableVersion': 'Available version',
  'updates.publishedAt': 'Published',
  'updates.staleData': 'This data could not be confirmed by a fresh check.',
  'updates.staleHint': 'The last check did not succeed.',
  'updates.loading': 'Loading...',
  'updates.newerAvailable': 'A newer community release is available.',
  'updates.upToDate': 'You are up to date.',
  'updates.releaseNotes': 'Release notes',
  'updates.noReleaseNotes': 'No release notes.',
  'updates.check': 'Check for updates',
  'updates.checking': 'Checking...',
  'updates.checked': 'Checked for updates',
  'updates.install': 'Install update',
  'updates.installing': 'Installing...',
  'updates.installed': 'Update installed',
  'updates.installedDetail': 'Version {{version}} is being installed.',
  'updates.installConfirmTitle': 'Install version {{version}}?',
  'updates.installConfirmText': 'The Portmaster core restarts itself. Version {{version}} is installed.',
  'updates.officialWarning': 'The official updater is used.',
  'updates.channelOff': 'Update checks are disabled.',
  'updates.failedCheck': 'The update check failed',
  'updates.failedInstall': 'The installation failed',
  'updates.errorUnreachable': 'The Portmaster service is not reachable.',
  'updates.errorChannelDisabled': 'Community updates are only available on the community update channel.',
  'updates.errorRateLimited': 'The release server is busy. Try again later.',
  'updates.errorGeneric': 'The request failed (HTTP {{status}}).',
  'updates.unknownError': 'Unknown error',
};

/** Minimal ConfigService replacement: only "core/updateChannel" is needed. */
class FakeConfigService {
  readonly channel$ = new Subject<string>();

  readonly save = jasmine.createSpy('save').and.returnValue(of(undefined));

  readonly watch = jasmine.createSpy('watch').and.callFake((key: string): Observable<string> => {
    if (key !== 'core/updateChannel') {
      throw new Error('unexpected option requested: ' + key);
    }

    return this.channel$.asObservable();
  });
}

/** The confirmation the dialog opened, so the test can answer it. */
class FakeDialogService {
  answer = 'yes';

  /** Every confirmation that was opened, in order. */
  readonly confirmations: Array<Record<string, unknown>> = [];

  readonly confirm = jasmine.createSpy('confirm').and.callFake((options: Record<string, unknown>) => {
    this.confirmations.push(options);

    return { onClose: of(this.answer) };
  });

  readonly create = jasmine.createSpy('create');
}

/** The dialog reference of this dialog. */
class FakeDialogRef {
  readonly data: Record<string, unknown> = {};

  readonly close = jasmine.createSpy('close');
}

/** An action indicator that only records what it was asked to show. */
class FakeActionIndicator {
  readonly success = jasmine.createSpy('success');
  readonly error = jasmine.createSpy('error');
  readonly info = jasmine.createSpy('info');
}

/** State of a channel that has a newer release available. */
function newerStatus(): CommunityUpdateStatus {
  return {
    channel: 'community',
    currentVersion: '2.2.9',
    availableVersion: '2.2.9-r3',
    installedVersion: '2.2.9',
    tag: 'v2.2.9-r3',
    isNewer: true,
    notes: 'Russian translation fixes',
    publishedAt: '2026-11-30T10:00:00Z',
    checkedAt: '2026-12-01T06:00:00Z',
  };
}

describe('CommunityUpdatesDialog', () => {
  let fixture: ComponentFixture<CommunityUpdatesDialog>;
  let component: CommunityUpdatesDialog;
  let httpMock: HttpTestingController;
  let config: FakeConfigService;
  let dialog: FakeDialogService;
  let dialogRef: FakeDialogRef;
  let indicator: FakeActionIndicator;

  const STATUS_URL = API_BASE + '/v1/updates/community';
  const INSTALL_URL = STATUS_URL + '/install';
  const CHECK_URL = STATUS_URL + '/check';

  beforeEach(async () => {
    config = new FakeConfigService();
    dialog = new FakeDialogService();
    dialogRef = new FakeDialogRef();
    indicator = new FakeActionIndicator();

    await TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, TranslateModule.forRoot(), CommunityUpdatesDialog],
      providers: [
        { provide: ConfigService, useValue: config },
        { provide: PORTMASTER_HTTP_API_ENDPOINT, useValue: API_BASE },
        { provide: SFNG_DIALOG_REF, useValue: dialogRef },
        { provide: SfngDialogService, useValue: dialog },
        { provide: ActionIndicatorService, useValue: indicator },
      ],
    }).compileComponents();

    const translate = TestBed.inject(TranslateService);
    translate.setDefaultLang('en');
    translate.setTranslation('en', EN);
    translate.use('en');

    fixture = TestBed.createComponent(CommunityUpdatesDialog);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    httpMock.verify();
  });

  /** Reports the given channel to the dialog and loads the state of the core. */
  function openCommunity(status: CommunityUpdateStatus = newerStatus()): void {
    config.channel$.next('community');
    httpMock.expectOne(STATUS_URL).flush(status);
    fixture.detectChanges();
  }

  it('does not ask for the community state on the official channel', () => {
    config.channel$.next('official');
    fixture.detectChanges();

    httpMock.expectNone(STATUS_URL);
    expect(component.showInstall).toBeFalse();
  });

  it('shows the install button only on the community channel', () => {
    openCommunity();

    expect(component.canInstall).toBeTrue();
    expect(component.showInstall).toBeTrue();
  });

  it('asks for confirmation before the update is installed', () => {
    openCommunity();
    dialog.answer = 'no';

    component.installUpdate();
    fixture.detectChanges();

    expect(dialog.confirmations.length).toBe(1);
    expect(dialog.confirmations[0]['header']).toBe('Install version 2.2.9-r3?');
    expect(dialog.confirmations[0]['message']).toContain('Version 2.2.9-r3 is installed.');

    // the installation was cancelled, so nothing may be posted
    httpMock.expectNone(INSTALL_URL);
    expect(component.installing).toBeFalse();
  });

  it('installs the release after the confirmation', () => {
    openCommunity();
    dialog.answer = 'yes';

    component.installUpdate();

    const request = httpMock.expectOne(INSTALL_URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ confirm: true, tag: 'v2.2.9-r3' });

    request.flush('installation started');
    fixture.detectChanges();

    expect(component.installing).toBeFalse();
    expect(indicator.success).toHaveBeenCalled();
    httpMock.expectNone(INSTALL_URL);
  });

  it('does not install a release of a channel that is no longer active', () => {
    openCommunity();
    config.channel$.next('official');
    fixture.detectChanges();

    component.installUpdate();

    httpMock.expectNone(INSTALL_URL);
    expect(dialog.confirmations.length).toBe(0);
  });

  it('drops the state of the community channel when the channel is switched', () => {
    openCommunity();
    expect(component.showInstall).toBeTrue();

    component.setChannel('official');

    expect(config.save).toHaveBeenCalledWith('core/updateChannel', 'official');
    expect(component.status).toBeNull();
    expect(component.showInstall).toBeFalse();
  });

  describe('error messages', () => {
    it('explains an unreachable core without leaking the request url', () => {
      config.channel$.next('community');
      httpMock.expectOne(STATUS_URL).error(new ProgressEvent('error'));
      fixture.detectChanges();

      expect(component.errorMsg).toBe(EN['updates.errorUnreachable']);

      const alert = fixture.nativeElement.querySelector('[role="alert"]');
      expect(alert.textContent).toContain(EN['updates.errorUnreachable']);
    });

    it('translates the channel error of the core', () => {
      config.channel$.next('community');
      httpMock.expectOne(STATUS_URL).flush(
        'community updates are disabled: the update channel is set to "official"',
        { status: 503, statusText: 'Service Unavailable' },
      );
      fixture.detectChanges();

      expect(component.errorMsg).toBe(EN['updates.errorChannelDisabled']);
      expect(component.errorMsg).not.toContain('update channel is set to');
    });

    it('does not show a raw english body of an unknown failure', () => {
      config.channel$.next('community');
      httpMock.expectOne(STATUS_URL).flush('internal server error',
        { status: 500, statusText: 'Internal Server Error' });
      fixture.detectChanges();

      expect(component.errorMsg).toBe('The request failed (HTTP 500).');
    });
  });

  it('checks for updates and reloads the state afterwards', () => {
    openCommunity();

    component.checkForUpdates();
    httpMock.expectOne(CHECK_URL).flush('checked 1 release');

    httpMock.expectOne(STATUS_URL).flush(newerStatus());
    fixture.detectChanges();

    expect(indicator.success).toHaveBeenCalled();
    expect(component.loading).toBeFalse();
  });
});
