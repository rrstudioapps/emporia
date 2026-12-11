import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { useInstantMocks } from '../../../testing/mock-latency';
import { AuthApi } from './auth.api';
import { DEMO_CREDENTIALS, MockAuthApi } from './auth.api.mock';
import { AuthSession } from './auth.models';
import { AuthService } from './auth.service';

function setup(): AuthService {
  TestBed.configureTestingModule({ providers: [{ provide: AuthApi, useClass: MockAuthApi }] });
  return TestBed.inject(AuthService);
}

describe('AuthService', () => {
  useInstantMocks();
  beforeEach(() => localStorage.clear());

  it('starts signed out', () => {
    const auth = setup();
    expect(auth.isAuthenticated()).toBe(false);
    expect(auth.user()).toBeNull();
  });

  it('stores the session on login and clears it on logout', async () => {
    const auth = setup();
    await firstValueFrom(auth.login({ ...DEMO_CREDENTIALS, remember: true }));

    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.initials()).toBe('AM');
    expect(localStorage.getItem('emporia.session')).toContain(DEMO_CREDENTIALS.email);

    await firstValueFrom(auth.logout());
    expect(auth.isAuthenticated()).toBe(false);
    expect(localStorage.getItem('emporia.session')).toBeNull();
  });

  it('restores a valid session and ignores an expired one', () => {
    const session = (expiresAt: number): AuthSession => ({
      token: 't',
      expiresAt: new Date(expiresAt).toISOString(),
      user: { id: 'u1', name: 'Jo Doe', email: 'jo@x.test', company: 'X', role: 'admin' },
    });

    localStorage.setItem('emporia.session', JSON.stringify(session(Date.now() + 60_000)));
    expect(setup().user()?.name).toBe('Jo Doe');

    TestBed.resetTestingModule();
    localStorage.setItem('emporia.session', JSON.stringify(session(Date.now() - 60_000)));
    expect(setup().isAuthenticated()).toBe(false);
  });

  it('patches the stored user', async () => {
    const auth = setup();
    await firstValueFrom(auth.login({ ...DEMO_CREDENTIALS, remember: true }));
    auth.patchUser({ name: 'Riley Stone' });
    expect(auth.initials()).toBe('RS');
    expect(JSON.parse(localStorage.getItem('emporia.session')!).user.name).toBe('Riley Stone');
  });
});
