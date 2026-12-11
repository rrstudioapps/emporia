import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../../../core/api/api.config';
import { SettingsApi } from './settings.api';
import { NotificationPrefs, PasswordChange, Profile, SecuritySettings } from './settings.models';

/** REST mapping under {baseUrl}/me/… — adjust paths to your backend. */
@Injectable()
export class HttpSettingsApi extends SettingsApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/me`;

  getProfile(): Observable<Profile> {
    return this.http.get<Profile>(`${this.url}/profile`);
  }
  updateProfile(profile: Profile): Observable<Profile> {
    return this.http.put<Profile>(`${this.url}/profile`, profile);
  }
  uploadAvatar(image: Blob): Observable<{ avatarUrl: string }> {
    const body = new FormData();
    body.append('avatar', image, 'avatar.jpg');
    return this.http.post<{ avatarUrl: string }>(`${this.url}/avatar`, body);
  }
  removeAvatar(): Observable<void> {
    return this.http.delete<void>(`${this.url}/avatar`);
  }
  getNotifications(): Observable<NotificationPrefs> {
    return this.http.get<NotificationPrefs>(`${this.url}/notifications`);
  }
  updateNotifications(prefs: NotificationPrefs): Observable<NotificationPrefs> {
    return this.http.put<NotificationPrefs>(`${this.url}/notifications`, prefs);
  }
  getSecurity(): Observable<SecuritySettings> {
    return this.http.get<SecuritySettings>(`${this.url}/security`);
  }
  changePassword(change: PasswordChange): Observable<void> {
    return this.http.post<void>(`${this.url}/password`, change);
  }
  setTwoFactor(enabled: boolean): Observable<SecuritySettings> {
    return this.http.put<SecuritySettings>(`${this.url}/security/2fa`, { enabled });
  }
  revokeSession(id: string): Observable<SecuritySettings> {
    return this.http.delete<SecuritySettings>(`${this.url}/sessions/${id}`);
  }
}
