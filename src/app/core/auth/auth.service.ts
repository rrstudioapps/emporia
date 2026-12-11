import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, finalize, tap } from 'rxjs';
import { storage } from '../storage/local-storage';
import { AuthApi } from './auth.api';
import {
  AccountUser,
  AuthSession,
  LoginRequest,
  PasswordResetConfirm,
  PasswordResetRequest,
  RegisterRequest,
} from './auth.models';

const SESSION_KEY = 'session';

/** Holds the current session as a signal and exposes login/register/logout. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(AuthApi);
  private readonly session = signal<AuthSession | null>(this.restore());

  readonly user = computed(() => this.session()?.user ?? null);
  readonly token = computed(() => this.session()?.token ?? null);
  readonly isAuthenticated = computed(() => this.session() !== null);
  readonly initials = computed(() =>
    (this.user()?.name ?? '')
      .split(/\s+/)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase(),
  );

  login(request: LoginRequest): Observable<AuthSession> {
    return this.api.login(request).pipe(tap((s) => this.store(s)));
  }

  register(request: RegisterRequest): Observable<AuthSession> {
    return this.api.register(request).pipe(tap((s) => this.store(s)));
  }

  logout(): Observable<void> {
    return this.api.logout().pipe(finalize(() => this.store(null)));
  }

  requestPasswordReset(request: PasswordResetRequest): Observable<void> {
    return this.api.requestPasswordReset(request);
  }

  resetPassword(request: PasswordResetConfirm): Observable<void> {
    return this.api.resetPassword(request);
  }

  /** Local profile update (e.g. after saving the settings form). */
  patchUser(changes: Partial<AccountUser>): void {
    this.session.update((s) => (s ? { ...s, user: { ...s.user, ...changes } } : s));
    storage.set(SESSION_KEY, this.session());
  }

  private store(session: AuthSession | null): void {
    this.session.set(session);
    if (session) storage.set(SESSION_KEY, session);
    else storage.remove(SESSION_KEY);
  }

  private restore(): AuthSession | null {
    const session = storage.get<AuthSession | null>(SESSION_KEY, null);
    if (!session || new Date(session.expiresAt).getTime() < Date.now()) return null;
    return session;
  }
}
