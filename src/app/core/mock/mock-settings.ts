import { signal } from '@angular/core';
import { storage } from '../storage/local-storage';

/**
 * Demo switches for the in-browser mock API (Settings → Appearance → Mock API), kept in localStorage.
 * They let you see loading and error states without a backend; they do nothing in `http` mode.
 */
export interface MockSettings {
  /** Answers take 1.5–3 s instead of a few hundred ms. */
  slowNetwork: boolean;
  /** Every data request fails with a simulated server error (sign-in still works). */
  failRequests: boolean;
}

const KEY = 'mock.settings';
const DEFAULTS: MockSettings = { slowNetwork: false, failRequests: false };

export const mockSettings = signal<MockSettings>({ ...DEFAULTS, ...storage.get<Partial<MockSettings>>(KEY, {}) });

export function updateMockSettings(changes: Partial<MockSettings>): void {
  mockSettings.update((s) => ({ ...s, ...changes }));
  storage.set(KEY, mockSettings());
}
