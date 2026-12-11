import { Provider } from '@angular/core';
import { AuthApi } from '../app/core/auth/auth.api';
import { MockAuthApi } from '../app/core/auth/auth.api.mock';
import { AccountUser, UserRole } from '../app/core/auth/auth.models';
import { storage } from '../app/core/storage/local-storage';

export const TEST_USER: AccountUser = {
  id: 'usr_demo',
  name: 'Alex Morgan',
  email: 'demo@emporia.app',
  company: 'Emporia',
  role: 'owner',
};

/**
 * Stores a valid session for `role` and returns the providers AuthService needs, so
 * AccessService (and the mock APIs that check permissions) see a signed-in user.
 * Call it in `beforeEach`, after clearing localStorage and before the first `TestBed.inject`.
 */
export function signInForTest(role: UserRole = 'owner'): Provider[] {
  storage.set('session', {
    token: 'test-token',
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    user: { ...TEST_USER, role },
  });
  return [{ provide: AuthApi, useClass: MockAuthApi }];
}
