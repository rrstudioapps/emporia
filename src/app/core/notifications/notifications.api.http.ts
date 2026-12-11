import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../api/api.config';
import { NotificationsApi } from './notifications.api';
import { AppNotification } from './notifications.models';

/**
 * Expects:
 *   GET  {baseUrl}/notifications        → AppNotification[]
 *   POST {baseUrl}/notifications/read   { ids } → 204
 */
@Injectable()
export class HttpNotificationsApi extends NotificationsApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/notifications`;

  list(): Observable<AppNotification[]> {
    return this.http.get<AppNotification[]>(this.url);
  }

  markRead(ids: string[]): Observable<void> {
    return this.http.post<void>(`${this.url}/read`, { ids });
  }
}
