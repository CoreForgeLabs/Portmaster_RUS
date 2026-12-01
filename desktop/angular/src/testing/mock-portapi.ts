import { Observable, Subject, of, throwError } from 'rxjs';

/** A single call that was recorded by the mock. */
export interface RecordedPortapiCall {
  method: 'query' | 'watchAll' | 'get' | 'create' | 'update' | 'delete';
  args: any[];
}

/**
 * A minimal, hand written stand-in for the "PortapiService" of
 * "@safing/portmaster-api".
 *
 * The real service is a WebSocket client that multiplexes requests over a
 * single connection. Testing services on top of it by faking the WebSocket
 * wire protocol is fragile (the real client batches incoming frames with
 * `bufferTime(25)`, so every assertion would need a "fakeAsync"/"tick"
 * dance), so we mock the "PortapiService" seam instead: every method just
 * records the call and answers from the canned responses below.
 */
export class MockPortapiService {
  /** All calls in the order they were made. */
  readonly calls: RecordedPortapiCall[] = [];

  /** Canned payloads for query()/get(), keyed by database key. */
  readonly results = new Map<string, any[]>();

  /** Streams returned by watchAll(), one per database key. */
  readonly watchStreams = new Map<string, Subject<any[]>>();

  /** Set to an error to make update() fail. */
  failUpdate: any = null;

  /** Returns all recorded calls of the given method. */
  callsTo(method: RecordedPortapiCall['method']): RecordedPortapiCall[] {
    return this.calls.filter(call => call.method === method);
  }

  /** Returns the database keys of all recorded calls of the given method. */
  keysOf(method: RecordedPortapiCall['method']): string[] {
    return this.callsTo(method).map(call => call.args[0]);
  }

  private record(method: RecordedPortapiCall['method'], args: any[]) {
    this.calls.push({ method, args });
  }

  query(key: string): Observable<any> {
    this.record('query', [key]);
    const items = this.results.get(key) ?? [];
    return of(...items.map(data => ({ key, data })));
  }

  watchAll(key: string, _opts?: any): Observable<any> {
    this.record('watchAll', [key]);
    let stream = this.watchStreams.get(key);
    if (!stream) {
      stream = new Subject<any[]>();
      this.watchStreams.set(key, stream);
    }

    return stream.asObservable();
  }

  get(key: string): Observable<any> {
    this.record('get', [key]);
    return of((this.results.get(key) ?? [])[0]);
  }

  create(key: string, payload: any): Observable<any> {
    this.record('create', [key, payload]);
    return of(null);
  }

  update(key: string, payload: any): Observable<any> {
    this.record('update', [key, payload]);
    if (this.failUpdate) {
      return throwError(() => this.failUpdate);
    }

    return of(null);
  }

  delete(key: string): Observable<any> {
    this.record('delete', [key]);
    return of(null);
  }
}
