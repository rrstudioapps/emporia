import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { useInstantMocks } from '../../../testing/mock-latency';
import { signInForTest } from '../../../testing/session';
import { API_MODE, ApiMode } from '../api/api.config';
import { storage } from '../storage/local-storage';
import { UserRole } from './auth.models';
import { AccessService } from './access.service';
import { AuthService } from './auth.service';

function setup(role: UserRole | null, mode: ApiMode = 'mock'): AccessService {
  const providers = role ? signInForTest(role) : signInForTest();
  if (!role) storage.remove('session');
  TestBed.configureTestingModule({
    providers: [provideRouter([]), ...providers, { provide: API_MODE, useValue: mode }],
  });
  return TestBed.inject(AccessService);
}

describe('AccessService', () => {
  useInstantMocks();
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('uses the role of the signed-in user', () => {
    const access = setup('admin');
    expect(access.actualRole()).toBe('admin');
    expect(access.role()).toBe('admin');
    expect(access.previewRole()).toBeNull();
    expect(access.can('team.manage')).toBe(true);
    expect(access.can('store.manage')).toBe(false);
  });

  it('grants nothing when signed out', () => {
    const access = setup(null);
    expect(access.role()).toBeNull();
    expect(access.can('orders.manage')).toBe(false);
  });

  it('previews another role and can go back', () => {
    const access = setup('owner');
    access.setPreview('viewer');
    expect(access.previewRole()).toBe('viewer');
    expect(access.role()).toBe('viewer');
    expect(access.can('orders.manage')).toBe(false);
    expect(access.actualRole()).toBe('owner');

    access.setPreview(null);
    expect(access.role()).toBe('owner');
    expect(access.can('store.manage')).toBe(true);
  });

  it('ignores a preview equal to the own role', () => {
    const access = setup('admin');
    access.setPreview('admin');
    expect(access.previewRole()).toBeNull();
    expect(access.role()).toBe('admin');
  });

  it('remembers the preview across reloads (mock mode)', () => {
    storage.set('role.preview', 'staff');
    const access = setup('owner');
    expect(access.canPreview).toBe(true);
    expect(access.role()).toBe('staff');
  });

  it('does not allow previews with the HTTP API', () => {
    storage.set('role.preview', 'viewer');
    const access = setup('owner', 'http');
    expect(access.canPreview).toBe(false);
    expect(access.role()).toBe('owner');
    access.setPreview('viewer');
    expect(access.previewRole()).toBeNull();
    expect(access.can('store.manage')).toBe(true);
  });

  it('clears the preview when the user signs out', async () => {
    const access = setup('owner');
    access.setPreview('viewer');
    TestBed.tick();
    await firstValueFrom(TestBed.inject(AuthService).logout());
    TestBed.tick();
    expect(access.previewRole()).toBeNull();
    expect(storage.get('role.preview', null)).toBeNull();
    expect(access.role()).toBeNull();
  });
});
