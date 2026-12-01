import { HttpErrorResponse } from '@angular/common/http';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ConfigService, PORTMASTER_HTTP_API_ENDPOINT } from '@safing/portmaster-api';
import { Observable, Subject } from 'rxjs';
import { CommunityUpdatesService, toUpdateChannel } from './community-updates.service';
import { CommunityUpdateStatus } from './community-updates.types';

const API_BASE = 'http://127.0.0.1:817/api';

/** Minimal ConfigService replacement: only "core/updateChannel" is needed. */
class FakeConfigService {
  readonly channel$ = new Subject<string>();

  readonly watch = jasmine.createSpy('watch').and.callFake((key: string): Observable<string> => {
    if (key !== 'core/updateChannel') {
      throw new Error('unexpected option requested: ' + key);
    }

    return this.channel$.asObservable();
  });

  readonly save = jasmine.createSpy('save');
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
    releaseUrl: 'https://github.com/Safing/portmaster/releases/tag/v2.2.9-r3',
    notes: 'Russian translation fixes',
    publishedAt: '2026-11-30T10:00:00Z',
    manifestUrl: 'https://example.org/manifest.json',
    assets: [
      { name: 'portmaster.zip', size: 1024, url: 'https://example.org/portmaster.zip' },
    ],
    checkedAt: '2026-12-01T06:00:00Z',
  };
}

describe('toUpdateChannel', () => {
  it('maps the known channels of the core', () => {
    expect(toUpdateChannel('community')).toBe('community');
    expect(toUpdateChannel('official')).toBe('official');
    expect(toUpdateChannel('off')).toBe('off');
  });

  it('treats unknown and missing values as the community channel', () => {
    expect(toUpdateChannel('')).toBe('community');
    expect(toUpdateChannel(null)).toBe('community');
    expect(toUpdateChannel(undefined)).toBe('community');
    expect(toUpdateChannel('something-new')).toBe('community');
  });
});

describe('CommunityUpdatesService', () => {
  let service: CommunityUpdatesService;
  let httpMock: HttpTestingController;
  let fake: FakeConfigService;

  beforeEach(() => {
    fake = new FakeConfigService();

    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        { provide: ConfigService, useValue: fake },
        { provide: PORTMASTER_HTTP_API_ENDPOINT, useValue: API_BASE },
      ],
    });

    service = TestBed.inject(CommunityUpdatesService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  describe('channel$', () => {
    it('maps the configured option and ignores repeats', () => {
      const channels: string[] = [];
      const subscription = service.channel$.subscribe(channel => channels.push(channel));

      fake.channel$.next('community');
      fake.channel$.next('community');
      fake.channel$.next('official');
      fake.channel$.next('off');
      fake.channel$.next('unknown-value');

      expect(channels).toEqual(['community', 'official', 'off', 'community']);
      expect(fake.watch).toHaveBeenCalledWith('core/updateChannel');

      subscription.unsubscribe();
    });
  });

  describe('getStatus', () => {
    it('requests the last known state of the channel', () => {
      let status: CommunityUpdateStatus | undefined;
      service.getStatus().subscribe(value => (status = value));

      const req = httpMock.expectOne(API_BASE + '/v1/updates/community');
      expect(req.request.method).toBe('GET');

      req.flush(newerStatus());

      expect(status!).toBeDefined();
      expect(status!.channel).toBe('community');
      expect(status!.currentVersion).toBe('2.2.9');
      expect(status!.availableVersion).toBe('2.2.9-r3');
      expect(status!.tag).toBe('v2.2.9-r3');
      expect(status!.isNewer).toBeTrue();
      expect(status!.notes).toBe('Russian translation fixes');
      expect(status!.assets!.length).toBe(1);
    });

    it('handles a channel that is up to date', () => {
      let status: CommunityUpdateStatus | undefined;
      service.getStatus().subscribe(value => (status = value));

      httpMock.expectOne(API_BASE + '/v1/updates/community').flush({
        channel: 'community',
        currentVersion: '2.2.9-r3',
        isNewer: false,
      } as CommunityUpdateStatus);

      expect(status!.isNewer).toBeFalse();
      expect(status!.availableVersion).toBeUndefined();
      expect(status!.tag).toBeUndefined();
    });

    it('reports a server error of the status endpoint', () => {
      let error: HttpErrorResponse | undefined;
      service.getStatus().subscribe({ error: err => (error = err) });

      httpMock
        .expectOne(API_BASE + '/v1/updates/community')
        .flush('update channel is disabled', { status: 403, statusText: 'Forbidden' });

      expect(error!).toBeDefined();
      expect(error!.status).toBe(403);
      expect(error!.error).toBe('update channel is disabled');
    });
  });

  describe('check', () => {
    it('posts to the check endpoint and returns the message of the core', () => {
      let message: string | undefined;
      service.check().subscribe(value => (message = value));

      const req = httpMock.expectOne(API_BASE + '/v1/updates/community/check');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toBeNull();
      expect(req.request.responseType).toBe('text');

      req.flush('checked, a newer release is available');

      expect(message).toBe('checked, a newer release is available');
    });

    it('reports a 403 as an error instead of a result', () => {
      let message: string | undefined;
      let error: HttpErrorResponse | undefined;
      service.check().subscribe({
        next: value => (message = value),
        error: err => (error = err),
      });

      httpMock
        .expectOne(API_BASE + '/v1/updates/community/check')
        .flush('community update channel is disabled', { status: 403, statusText: 'Forbidden' });

      expect(message).toBeUndefined();
      expect(error!).toBeInstanceOf(HttpErrorResponse);
      expect(error!.status).toBe(403);
      expect(error!.error).toBe('community update channel is disabled');
    });

    it('reports a 503 as an error instead of a result', () => {
      let message: string | undefined;
      let error: HttpErrorResponse | undefined;
      service.check().subscribe({
        next: value => (message = value),
        error: err => (error = err),
      });

      httpMock
        .expectOne(API_BASE + '/v1/updates/community/check')
        .flush('upstream registry is unavailable', { status: 503, statusText: 'Service Unavailable' });

      expect(message).toBeUndefined();
      expect(error!.status).toBe(503);
      expect(error!.error).toBe('upstream registry is unavailable');
    });

    it('never emits a result for a failed request', () => {
      let emitted = 0;
      service.check().subscribe({ next: () => emitted++, error: () => undefined });

      httpMock
        .expectOne(API_BASE + '/v1/updates/community/check')
        .flush('boom', { status: 503, statusText: 'Service Unavailable' });

      expect(emitted).toBe(0);
    });
  });

  describe('install', () => {
    it('posts the confirmation without a tag', () => {
      let message: string | undefined;
      service.install().subscribe(value => (message = value));

      const req = httpMock.expectOne(API_BASE + '/v1/updates/community/install');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ confirm: true });
      expect(req.request.responseType).toBe('text');

      req.flush('installed');

      expect(message).toBe('installed');
    });

    it('pins the installation to a release tag', () => {
      service.install('v2.2.9-r3').subscribe();

      const req = httpMock.expectOne(API_BASE + '/v1/updates/community/install');
      expect(req.request.body).toEqual({ confirm: true, tag: 'v2.2.9-r3' });

      req.flush('installed');
    });

    it('reports a rejected installation', () => {
      let error: HttpErrorResponse | undefined;
      service.install().subscribe({ error: err => (error = err) });

      httpMock
        .expectOne(API_BASE + '/v1/updates/community/install')
        .flush('manifest is missing the ui bundle', { status: 500, statusText: 'Internal Server Error' });

      expect(error!.status).toBe(500);
      expect(error!.error).toBe('manifest is missing the ui bundle');
    });
  });
});
