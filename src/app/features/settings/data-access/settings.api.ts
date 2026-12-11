import { Observable } from 'rxjs';
import { NotificationPrefs, PasswordChange, Profile, SecuritySettings } from './settings.models';

/** Contract for account settings. */
export abstract class SettingsApi {
  abstract getProfile(): Observable<Profile>;
  abstract updateProfile(profile: Profile): Observable<Profile>;
  /** Stores the (already resized) image and returns the URL to display it. */
  abstract uploadAvatar(image: Blob): Observable<{ avatarUrl: string }>;
  abstract removeAvatar(): Observable<void>;
  abstract getNotifications(): Observable<NotificationPrefs>;
  abstract updateNotifications(prefs: NotificationPrefs): Observable<NotificationPrefs>;
  abstract getSecurity(): Observable<SecuritySettings>;
  abstract changePassword(change: PasswordChange): Observable<void>;
  abstract setTwoFactor(enabled: boolean): Observable<SecuritySettings>;
  abstract revokeSession(id: string): Observable<SecuritySettings>;
}
