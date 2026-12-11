import { TestBed } from '@angular/core/testing';
import { NavigationError, RedirectCommand } from '@angular/router';
import { storage } from '../core/storage/local-storage';
import { ToastService } from '../shared/ui/toast.service';
import { handleNavigationError } from './navigation-error';

const navError = (url: string, error: unknown) => new NavigationError(1, url, error);
const run = (event: NavigationError) => TestBed.runInInjectionContext(() => handleNavigationError(event));

describe('handleNavigationError', () => {
  beforeEach(() => storage.remove('chunkReload'));
  afterEach(() => vi.restoreAllMocks());

  it('shows an error toast when a navigation fails', () => {
    run(navError('/orders', new Error('Something broke')));
    const toasts = TestBed.inject(ToastService).toasts();
    expect(toasts).toHaveLength(1);
    expect(toasts[0].kind).toBe('error');
  });

  it('does not reload in a loop when the chunk is still missing', () => {
    storage.set('chunkReload', { url: '/orders', at: Date.now() });
    run(navError('/orders', new TypeError('Failed to fetch dynamically imported module: /chunk-x.js')));
    expect(TestBed.inject(ToastService).toasts()).toHaveLength(1);
  });

  it('does not reload while offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    run(navError('/orders', new TypeError('Failed to fetch dynamically imported module: /chunk-x.js')));
    expect(TestBed.inject(ToastService).toasts()).toHaveLength(1);
    expect(storage.get('chunkReload', null)).toBeNull();
  });

  it('falls back to the home page when the very first navigation fails', () => {
    const result = run(navError('/orders', new Error('Something broke')));
    expect(result).toBeInstanceOf(RedirectCommand);
  });
});
