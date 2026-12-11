import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { mockResponse } from '../mock/mock-response';
import { storage } from '../storage/local-storage';
import { NotificationsApi } from './notifications.api';
import { AppNotification } from './notifications.models';

const READ_KEY = 'mock.readNotifications';
/** Notifications created by the demo (e.g. stock dropped below the threshold after a correction). */
const EXTRA_KEY = 'mock.extraNotifications';
const EXTRA_MAX = 20;
const MINUTE = 60_000;

type ExtraNotification = Pick<AppNotification, 'id' | 'kind' | 'title' | 'createdAt' | 'link'>;

/** Adds a notification at the top of the fake feed (in localStorage, the last 20 at most). */
export function addMockNotification(n: Pick<AppNotification, 'kind' | 'title' | 'link'>): void {
  const list = storage.get<ExtraNotification[]>(EXTRA_KEY, []);
  const id = `ntf_x${Date.now().toString(36)}${list.length}`;
  storage.set(EXTRA_KEY, [{ ...n, id, createdAt: new Date().toISOString() }, ...list].slice(0, EXTRA_MAX));
}

/** A fixed feed with timestamps relative to now; read state is kept in localStorage. */
const FEED: (Omit<AppNotification, 'createdAt' | 'read'> & { minutesAgo: number; initiallyRead?: boolean })[] = [
  { id: 'ntf_6', kind: 'order', title: 'New order #5012 from a first-time customer', minutesAgo: 12 },
  { id: 'ntf_5', kind: 'refund', title: 'Order #4987 was refunded in full', minutesAgo: 64 },
  { id: 'ntf_4', kind: 'low_stock', title: '4 products are running low on stock', minutesAgo: 5 * 60 },
  { id: 'ntf_3', kind: 'customer', title: '38 new customers this week', minutesAgo: 26 * 60, initiallyRead: true },
  { id: 'ntf_2', kind: 'report', title: 'Your weekly sales summary is ready', minutesAgo: 3 * 24 * 60, initiallyRead: true },
];

@Injectable()
export class MockNotificationsApi extends NotificationsApi {
  list(): Observable<AppNotification[]> {
    return mockResponse(() => {
      const read = new Set(storage.get<string[]>(READ_KEY, []));
      const extra = storage.get<ExtraNotification[]>(EXTRA_KEY, []).map((n) => ({ ...n, read: read.has(n.id) }));
      return [...extra, ...FEED.map(({ minutesAgo, initiallyRead, ...n }) => ({
        ...n,
        createdAt: new Date(Date.now() - minutesAgo * MINUTE).toISOString(),
        read: !!initiallyRead || read.has(n.id),
      }))];
    });
  }

  markRead(ids: string[]): Observable<void> {
    return mockResponse(() => {
      storage.set(READ_KEY, [...new Set([...storage.get<string[]>(READ_KEY, []), ...ids])]);
    });
  }
}
