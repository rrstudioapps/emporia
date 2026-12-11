import { Observable } from 'rxjs';
import { AppNotification } from './notifications.models';

/** Contract for the topbar notification feed (newest first). */
export abstract class NotificationsApi {
  abstract list(): Observable<AppNotification[]>;
  abstract markRead(ids: string[]): Observable<void>;
}
