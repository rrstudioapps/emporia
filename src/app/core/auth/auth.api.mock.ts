import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { mockError, mockResponse } from '../mock/mock-response';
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

/** Where the mock settings API keeps the uploaded profile photo. */
export const MOCK_AVATAR_KEY = 'mock.avatar';

/** Credentials shown on the login page. */
export const DEMO_CREDENTIALS = { email: 'demo@emporia.app', password: 'emporia-demo' };

interface StoredAccount extends AccountUser {
  password: string;
}

interface ResetToken {
  token: string;
  email: string;
  expiresAt: number;
}

const RESET_TTL_MS = 60 * 60 * 1000;

/**
 * There is no mail server in mock mode, so the forgot-password page uses this
 * to show the link that would have been emailed.
 */
export function latestMockResetToken(email: string): string | null {
  const tokens = storage.get<ResetToken[]>('mock.resetTokens', []).reverse();
  return tokens.find((t) => t.email.toLowerCase() === email.toLowerCase())?.token ?? null;
}

const DEMO_ACCOUNT: StoredAccount = {
  id: 'usr_demo',
  name: 'Alex Morgan',
  email: DEMO_CREDENTIALS.email,
  company: 'Emporia Labs',
  role: 'owner',
  password: DEMO_CREDENTIALS.password,
};

/**
 * In-browser fake auth server. Registered accounts are kept in localStorage
 * so sign-up → sign-in works across reloads. Never use in production.
 */
@Injectable()
export class MockAuthApi extends AuthApi {
  private accounts(): StoredAccount[] {
    return [DEMO_ACCOUNT, ...storage.get<StoredAccount[]>('mock.accounts', [])];
  }

  login({ email, password, remember }: LoginRequest): Observable<AuthSession> {
    const account = this.accounts().find((a) => a.email.toLowerCase() === email.toLowerCase());
    if (!account || account.password !== password) {
      return mockError('Invalid email or password.', 401);
    }
    return mockResponse(() => this.session(account, remember ? 30 : 1), { canFail: false });
  }

  register(request: RegisterRequest): Observable<AuthSession> {
    if (this.accounts().some((a) => a.email.toLowerCase() === request.email.toLowerCase())) {
      return mockError('An account with this email already exists.', 409);
    }
    const account: StoredAccount = {
      id: `usr_${Date.now().toString(36)}`,
      role: 'owner',
      ...request,
    };
    storage.set('mock.accounts', [...storage.get<StoredAccount[]>('mock.accounts', []), account]);
    return mockResponse(() => this.session(account, 1), { canFail: false });
  }

  logout(): Observable<void> {
    return mockResponse(() => undefined, { canFail: false });
  }

  requestPasswordReset({ email }: PasswordResetRequest): Observable<void> {
    // A malformed address is refused; it says nothing about which accounts exist.
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return mockError('Enter a valid email address.', 422);
    return mockResponse(() => {
      // Same response whether or not the account exists, like a real server should.
      if (!this.accounts().some((a) => a.email.toLowerCase() === email.toLowerCase())) return;
      const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
      const live = storage.get<ResetToken[]>('mock.resetTokens', []).filter((t) => t.expiresAt > Date.now());
      storage.set('mock.resetTokens', [...live, { token, email, expiresAt: Date.now() + RESET_TTL_MS }]);
    });
  }

  resetPassword({ token, password }: PasswordResetConfirm): Observable<void> {
    const tokens = storage.get<ResetToken[]>('mock.resetTokens', []);
    const entry = tokens.find((t) => t.token === token && t.expiresAt > Date.now());
    if (!entry) return mockError('This reset link is invalid or has expired. Request a new one.', 410);

    storage.set('mock.resetTokens', tokens.filter((t) => t !== entry));
    // The demo account keeps its published password so the login hint stays valid.
    const registered = storage.get<StoredAccount[]>('mock.accounts', []);
    storage.set(
      'mock.accounts',
      registered.map((a) => (a.email.toLowerCase() === entry.email.toLowerCase() ? { ...a, password } : a)),
    );
    return mockResponse(() => undefined);
  }

  private session({ password: _password, ...user }: StoredAccount, days: number): AuthSession {
    return {
      token: `mock.${btoa(user.id)}.${Date.now()}`,
      expiresAt: new Date(Date.now() + days * 86_400_000).toISOString(),
      user: {
        ...user,
        avatarUrl: storage.get<string | undefined>(MOCK_AVATAR_KEY, undefined),
      },
    };
  }
}
