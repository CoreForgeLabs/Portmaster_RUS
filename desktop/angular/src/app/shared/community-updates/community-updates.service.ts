import { HttpClient } from '@angular/common/http';
import { Inject, Injectable } from '@angular/core';
import { ConfigService, PORTMASTER_HTTP_API_ENDPOINT, StringSetting } from '@safing/portmaster-api';
import { Observable, distinctUntilChanged, map } from 'rxjs';
import { CommunityUpdateInstallRequest, CommunityUpdateStatus, UpdateChannel } from './community-updates.types';

/**
 * Returns the update channel for a raw `core/updateChannel` value.
 *
 * Unknown values are treated as the community channel: that is the default of
 * the fork and it keeps the UI usable when the core reports something we do
 * not know yet.
 */
export function toUpdateChannel(value: string | undefined | null): UpdateChannel {
  switch (value) {
    case 'official':
      return 'official';
    case 'off':
      return 'off';
    default:
      return 'community';
  }
}

/**
 * Client of the community update channel of the RUS fork.
 *
 * The API is not part of the PortAPI database, it consists of plain HTTP
 * endpoints of the core. `PortapiService` only wraps a fixed list of such
 * endpoints (`checkForUpdates()`, `reloadUI()`, ...) and has no generic
 * helper for arbitrary action endpoints, so - exactly like `PortapiService`
 * itself and `DirBrowserComponent` do it - this service uses the shared
 * `PORTMASTER_HTTP_API_ENDPOINT` together with Angular's `HttpClient`.
 *
 * All endpoints require the update channel to be "community" and fail with a
 * `400` otherwise.
 */
@Injectable({ providedIn: 'root' })
export class CommunityUpdatesService {
  /** The configured update channel, watched from the core configuration. */
  readonly channel$: Observable<UpdateChannel> = this.configService
    .watch<StringSetting>('core/updateChannel')
    .pipe(
      map(value => toUpdateChannel(value)),
      distinctUntilChanged(),
    );

  constructor(
    private readonly http: HttpClient,
    private readonly configService: ConfigService,
    @Inject(PORTMASTER_HTTP_API_ENDPOINT) private readonly httpAPI: string,
  ) { }

  /**
   * Returns the last known state of the community update channel without
   * performing a network request of its own.
   */
  getStatus(): Observable<CommunityUpdateStatus> {
    return this.http.get<CommunityUpdateStatus>(`${this.httpAPI}/v1/updates/community`);
  }

  /**
   * Forces a check for a newer community release.
   *
   * @returns The human readable result message of the core.
   */
  check(): Observable<string> {
    return this.http.post(`${this.httpAPI}/v1/updates/community/check`, null, {
      responseType: 'text',
    });
  }

  /**
   * Downloads and installs the latest community release. Only the UI bundle and
   * the core binary are replaced, everything else is left untouched. The core
   * restarts a moment after the response has been sent.
   *
   * @param tag Optionally pin the installation to one exact release tag.
   * @returns The human readable result message of the core.
   */
  install(tag?: string): Observable<string> {
    const request: CommunityUpdateInstallRequest = { confirm: true };
    if (!!tag) {
      request.tag = tag;
    }

    return this.http.post(`${this.httpAPI}/v1/updates/community/install`, request, {
      responseType: 'text',
    });
  }
}
