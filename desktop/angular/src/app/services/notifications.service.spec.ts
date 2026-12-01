import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { PortapiService } from '@safing/portmaster-api';

import { MockPortapiService } from '../../testing/mock-portapi';
import { INTEGRATION_SERVICE } from '../integration';
import { ActionIndicatorService } from '../shared/action-indicator';
import { NotificationsService } from './notifications.service';
import { Action, Notification, NotificationState, NotificationType } from './notifications.types';

describe('NotificationsService', () => {
  const prefix = 'notifications:all/';

  let portapi: MockPortapiService;
  let service: NotificationsService;
  let actionIndicator: { error: jasmine.Spy; getErrorMessgae: jasmine.Spy };

  /** A plain action without a type - it has no side effect besides resolving the notification. */
  const genericAction = (id: string): Action => ({
    ID: id,
    Text: id,
    Type: '',
    Visibility: '',
  });

  beforeEach(() => {
    portapi = new MockPortapiService();
    actionIndicator = {
      error: jasmine.createSpy('error'),
      getErrorMessgae: jasmine.createSpy('getErrorMessgae').and.returnValue('some error'),
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: PortapiService, useValue: portapi },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
        { provide: HttpClient, useValue: {} },
        { provide: ActionIndicatorService, useValue: actionIndicator },
        { provide: TranslateService, useValue: { instant: (key: string) => key } },
        { provide: INTEGRATION_SERVICE, useValue: {} },
      ],
    });

    service = TestBed.inject(NotificationsService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('reading notifications', () => {
    it('should query all notifications with the notification prefix', () => {
      portapi.results.set(prefix + 'updates:', [{ EventID: 'a' }, { EventID: 'b' }]);

      let result: Notification<any>[] | undefined;
      service.query('updates:').subscribe(value => (result = value));

      expect(portapi.keysOf('query')).toEqual([prefix + 'updates:']);
      expect(result as any).toEqual([{ EventID: 'a' }, { EventID: 'b' }]);
    });

    it('should return an empty array when the query has no results', () => {
      let result: Notification<any>[] | undefined;
      service.query('updates:').subscribe(value => (result = value));

      expect(result).toEqual([]);
    });

    it('should get a single notification by its id using the notification prefix', () => {
      portapi.results.set(prefix + 'my-notif', [{ EventID: 'my-notif' }]);

      let result: Notification<any> | undefined;
      service.get('my-notif').subscribe(value => (result = value));

      expect(portapi.keysOf('get')).toEqual([prefix + 'my-notif']);
      expect(result as any).toEqual({ EventID: 'my-notif' });
    });

    it('should watch all notifications using the notification prefix', () => {
      service.watchAll('updates:').subscribe();

      // the first call comes from "new$", which is set up in the constructor
      expect(portapi.keysOf('watchAll')).toEqual([prefix, prefix + 'updates:']);
    });

    it('should only emit active notifications on new$', () => {
      const emitted: Notification<any>[][] = [];
      service.new$.subscribe(value => emitted.push(value));

      const stream = portapi.watchStreams.get(prefix)!;
      expect(stream).toBeDefined();

      stream.next([{ EventID: 'active', State: NotificationState.Active } as Notification]);
      expect(emitted[emitted.length - 1]).toEqual([{ EventID: 'active', State: NotificationState.Active } as Notification]);

      stream.next([{ EventID: 'no-state' } as Notification]);
      expect(emitted[emitted.length - 1]).toEqual([{ EventID: 'no-state' } as Notification]);

      stream.next([{ EventID: 'responded', State: NotificationState.Responded } as Notification]);
      expect(emitted[emitted.length - 1]).toEqual([]);

      stream.next([{ EventID: 'executed', State: NotificationState.Executed } as Notification]);
      expect(emitted[emitted.length - 1]).toEqual([]);
    });
  });

  describe('creating notifications', () => {
    it('should create a notification from an object', () => {
      const notification: Partial<Notification<any>> = {
        EventID: 'my-awesome-notification',
        Message: 'a message',
        Type: NotificationType.Info,
        AvailableActions: [
          { ID: 'action-no', Text: 'No', Type: '', Visibility: '' },
        ],
      };

      service.create(notification).subscribe();

      expect(portapi.keysOf('create')).toEqual([prefix + 'my-awesome-notification']);
      expect(portapi.callsTo('create')[0].args[1]).toBe(notification);
    });

    it('should create a notification from parameters', () => {
      service.create('my-param-notification', 'message', NotificationType.Prompt, { Category: 'testing' }).subscribe();

      expect(portapi.keysOf('create')).toEqual([prefix + 'my-param-notification']);
      expect(portapi.callsTo('create')[0].args[1]).toEqual({
        Category: 'testing',
        EventID: 'my-param-notification',
        State: NotificationState.Active,
        Message: 'message',
        Type: NotificationType.Prompt,
      });
    });

    it('should fail without a notification id', () => {
      let error: any;
      service.create({ Message: 'message', Type: NotificationType.Info }).subscribe({ error: err => (error = err) });

      expect(error).toBe('Notification ID is required');
      expect(portapi.callsTo('create').length).toBe(0);
    });

    it('should fail without a notification message', () => {
      let error: any;
      service.create({ EventID: 'no-message', Type: NotificationType.Info }).subscribe({ error: err => (error = err) });

      expect(error).toBe('Notification message is required');
      expect(portapi.callsTo('create').length).toBe(0);
    });

    it('should fail without a notification type', () => {
      let error: any;
      service.create({ EventID: 'no-type', Message: 'message' } as any).subscribe({ error: err => (error = err) });

      expect(error).toBe('Notification type is required');
      expect(portapi.callsTo('create').length).toBe(0);
    });
  });

  describe('executing notification actions', () => {
    it('should mark the notification as responded using a notif object', async () => {
      const notif = { EventID: 'updates:core-update-available' } as Notification;

      await service.execute(notif, genericAction('restart')).toPromise();

      const updates = portapi.callsTo('update');
      expect(updates.length).toBe(1);
      expect(updates[0].args[0]).toBe(prefix + 'updates:core-update-available');
      expect(updates[0].args[1]).toEqual({
        EventID: 'updates:core-update-available',
        SelectedActionID: 'restart',
      });
      expect(actionIndicator.error).not.toHaveBeenCalled();
    });

    it('should mark the notification as responded using a notif id', async () => {
      await service.execute('updates:core-update-available', genericAction('restart')).toPromise();

      const updates = portapi.callsTo('update');
      expect(updates.length).toBe(1);
      expect(updates[0].args[0]).toBe(prefix + 'updates:core-update-available');
      expect(updates[0].args[1]).toEqual({
        EventID: 'updates:core-update-available',
        SelectedActionID: 'restart',
      });
    });

    it('should report an error for an unknown action type but still resolve the notification', async () => {
      const action = { ID: 'do-it', Text: 'Do it', Type: 'unknown-action-type', Visibility: '', Payload: {} } as unknown as Action;

      await service.execute('some-notification', action).toPromise();

      expect(actionIndicator.error).toHaveBeenCalled();
      expect(portapi.keysOf('update')).toEqual([prefix + 'some-notification']);
    });

    it('should report an error when updating the notification fails', async () => {
      portapi.failUpdate = 'connection lost';

      await service.execute('some-notification', genericAction('do-it')).toPromise();

      expect(actionIndicator.error).toHaveBeenCalled();
      expect(actionIndicator.getErrorMessgae).toHaveBeenCalledWith('connection lost');
    });
  });

  describe('resolving pending actions', () => {
    it('should resolve a pending notification using a notif object', () => {
      const notif = { EventID: 'updates:core-update-available' } as Notification;

      service.resolvePending(notif, 100).subscribe();

      expect(portapi.keysOf('update')).toEqual([prefix + 'updates:core-update-available']);
      expect(portapi.callsTo('update')[0].args[1]).toEqual({
        EventID: 'updates:core-update-available',
        State: NotificationState.Responded,
      });
    });

    it('should resolve a pending notification using a notif id', () => {
      service.resolvePending('updates:core-update-available').subscribe();

      expect(portapi.keysOf('update')).toEqual([prefix + 'updates:core-update-available']);
      expect(portapi.callsTo('update')[0].args[1]).toEqual({
        EventID: 'updates:core-update-available',
        State: NotificationState.Responded,
      });
    });

    it('should refuse to resolve an already executed notification', () => {
      const notif = {
        EventID: 'updates:core-update-available',
        State: NotificationState.Executed,
      } as Notification;

      let error: any;
      service.resolvePending(notif).subscribe({ error: err => (error = err) });

      expect(error).toBe('Notification updates:core-update-available already executed');
      expect(portapi.callsTo('update').length).toBe(0);
    });
  });

  describe('deleting notifications', () => {
    // The delete call must use the same "notifications:all/" prefix as get/update/create,
    // otherwise it targets a different (non-existent) key.
    it('should delete a notification using a notif object', () => {
      service.delete({ EventID: 'my-notif' } as Notification).subscribe();

      expect(portapi.keysOf('delete')).toEqual([prefix + 'my-notif']);
    });

    it('should delete a notification using a notif id', () => {
      service.delete('my-notif').subscribe();

      expect(portapi.keysOf('delete')).toEqual([prefix + 'my-notif']);
    });
  });
});