import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { useInstantMocks } from '../../../testing/mock-latency';
import { ApiError } from '../mock/mock-response';
import { DEMO_CREDENTIALS, MockAuthApi, latestMockResetToken } from './auth.api.mock';

describe('MockAuthApi', () => {
  useInstantMocks();
  let api: MockAuthApi;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [MockAuthApi] });
    api = TestBed.inject(MockAuthApi);
  });

  it('signs in the demo account and never returns the password', async () => {
    const session = await firstValueFrom(api.login({ ...DEMO_CREDENTIALS, remember: false }));
    expect(session.user.email).toBe(DEMO_CREDENTIALS.email);
    expect('password' in session.user).toBe(false);
    expect(new Date(session.expiresAt).getTime()).toBeGreaterThan(Date.now());
  });

  it('rejects wrong credentials with a 401', async () => {
    const error = await firstValueFrom(api.login({ email: DEMO_CREDENTIALS.email, password: 'nope', remember: false })).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(401);
  });

  it('registers new accounts once', async () => {
    const account = { name: 'Sam Lee', company: 'Acme', email: 'sam@acme.test', password: 'secret123' };
    await firstValueFrom(api.register(account));
    await expect(firstValueFrom(api.login({ email: 'SAM@acme.test', password: 'secret123', remember: true }))).resolves.toBeTruthy();

    const duplicate = await firstValueFrom(api.register(account)).catch((e) => e);
    expect(duplicate.status).toBe(409);
  });

  describe('password reset', () => {
    const account = { name: 'Sam Lee', company: 'Acme', email: 'sam@acme.test', password: 'old-password' };

    beforeEach(async () => {
      await firstValueFrom(api.register(account));
    });

    it('issues a token and lets the user sign in with the new password', async () => {
      await firstValueFrom(api.requestPasswordReset({ email: account.email }));
      const token = latestMockResetToken(account.email);
      expect(token).toMatch(/^[0-9a-f]{32}$/);

      await firstValueFrom(api.resetPassword({ token: token!, password: 'new-password' }));

      await expect(firstValueFrom(api.login({ email: account.email, password: 'new-password', remember: false }))).resolves.toBeTruthy();
      const old = await firstValueFrom(api.login({ email: account.email, password: 'old-password', remember: false })).catch((e) => e);
      expect(old.status).toBe(401);
    });

    it('accepts each token only once', async () => {
      await firstValueFrom(api.requestPasswordReset({ email: account.email }));
      const token = latestMockResetToken(account.email)!;
      await firstValueFrom(api.resetPassword({ token, password: 'new-password' }));

      const reused = await firstValueFrom(api.resetPassword({ token, password: 'again' })).catch((e) => e);
      expect(reused.status).toBe(410);
    });

    it('answers the same way for unknown emails without issuing a token', async () => {
      await expect(firstValueFrom(api.requestPasswordReset({ email: 'ghost@nowhere.test' }))).resolves.toBeUndefined();
      expect(latestMockResetToken('ghost@nowhere.test')).toBeNull();
    });

    it('refuses a malformed email with 422', async () => {
      const error = await firstValueFrom(api.requestPasswordReset({ email: 'not-an-email' })).catch((e) => e);
      expect(error.status).toBe(422);
    });

    it('keeps the published demo password', async () => {
      await firstValueFrom(api.requestPasswordReset({ email: DEMO_CREDENTIALS.email }));
      const token = latestMockResetToken(DEMO_CREDENTIALS.email)!;
      await firstValueFrom(api.resetPassword({ token, password: 'changed-it' }));
      await expect(firstValueFrom(api.login({ ...DEMO_CREDENTIALS, remember: false }))).resolves.toBeTruthy();
    });
  });
});
