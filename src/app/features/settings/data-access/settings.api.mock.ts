import { Injectable, inject } from '@angular/core';
import { Observable, from, switchMap } from 'rxjs';
import { MOCK_AVATAR_KEY } from '../../../core/auth/auth.api.mock';
import { AuthService } from '../../../core/auth/auth.service';
import { mockError, mockResponse } from '../../../core/mock/mock-response';
import { storage } from '../../../core/storage/local-storage';
import { blobToDataUrl } from '../../../shared/utils/image';
import { SettingsApi } from './settings.api';
import { NotificationPrefs, PasswordChange, Profile, SecuritySettings } from './settings.models';

const DEFAULT_NOTIFICATIONS: NotificationPrefs = {
  weeklyReport: true,
  lowStockAlerts: true,
  refundAlerts: true,
  newOrders: false,
  productUpdates: false,
  lowStockThreshold: 5,
  channel: 'email',
};

/** Settings persisted in localStorage; the profile is seeded from the signed-in user. */
@Injectable()
export class MockSettingsApi extends SettingsApi {
  private readonly auth = inject(AuthService);

  getProfile(): Observable<Profile> {
    const user = this.auth.user();
    return mockResponse(() =>
      storage.get<Profile>('mock.profile', {
        name: user?.name ?? '',
        email: user?.email ?? '',
        company: user?.company ?? '',
        jobTitle: 'Head of Growth',
        timezone: 'Europe/Rome',
        language: 'en',
      }),
    );
  }

  updateProfile(profile: Profile): Observable<Profile> {
    if (profile.email.endsWith('@example.com')) {
      return mockError('example.com addresses are reserved. Use a real domain.', 422);
    }
    return mockResponse(() => {
      storage.set('mock.profile', profile);
      return profile;
    });
  }

  uploadAvatar(image: Blob): Observable<{ avatarUrl: string }> {
    // No file server in mock mode: keep the thumbnail as a data URL (a few KB).
    return from(blobToDataUrl(image)).pipe(
      switchMap((avatarUrl) =>
        mockResponse(() => {
          storage.set(MOCK_AVATAR_KEY, avatarUrl);
          return { avatarUrl };
        }),
      ),
    );
  }

  removeAvatar(): Observable<void> {
    return mockResponse(() => storage.remove(MOCK_AVATAR_KEY));
  }

  getNotifications(): Observable<NotificationPrefs> {
    return mockResponse(() => storage.get('mock.notifications', DEFAULT_NOTIFICATIONS));
  }

  updateNotifications(prefs: NotificationPrefs): Observable<NotificationPrefs> {
    return mockResponse(() => {
      storage.set('mock.notifications', prefs);
      return prefs;
    });
  }

  getSecurity(): Observable<SecuritySettings> {
    return mockResponse(() => this.security());
  }

  changePassword({ current }: PasswordChange): Observable<void> {
    // Demo rule: the current password of the demo account is "emporia-demo".
    if (current !== 'emporia-demo') return mockError('Current password is incorrect.', 422);
    return mockResponse(() => undefined);
  }

  setTwoFactor(enabled: boolean): Observable<SecuritySettings> {
    return mockResponse(() => this.saveSecurity({ ...this.security(), twoFactorEnabled: enabled }));
  }

  revokeSession(id: string): Observable<SecuritySettings> {
    return mockResponse(() => {
      const s = this.security();
      return this.saveSecurity({ ...s, sessions: s.sessions.filter((x) => x.id !== id) });
    });
  }

  private security(): SecuritySettings {
    const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
    return storage.get<SecuritySettings>('mock.security', {
      twoFactorEnabled: false,
      sessions: [
        { id: 's1', device: 'Chrome on macOS', location: 'Milan, Italy', lastSeen: ago(0), current: true },
        { id: 's2', device: 'Safari on iPhone', location: 'Milan, Italy', lastSeen: ago(5), current: false },
        { id: 's3', device: 'Firefox on Windows', location: 'Berlin, Germany', lastSeen: ago(76), current: false },
      ],
    });
  }

  private saveSecurity(s: SecuritySettings): SecuritySettings {
    storage.set('mock.security', s);
    return s;
  }
}
