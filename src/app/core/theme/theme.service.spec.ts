import { TestBed } from '@angular/core/testing';
import { storage } from '../storage/local-storage';
import { ThemeService } from './theme.service';

describe('ThemeService accent and density', () => {
  const root = document.documentElement;

  beforeEach(() => {
    // jsdom has no matchMedia
    window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener: () => undefined })) as never;
    for (const key of ['theme', 'accent', 'density']) storage.remove(key);
    delete root.dataset['accent'];
    delete root.dataset['density'];
  });

  it('applies and saves the accent; orange (default) leaves no attribute', async () => {
    const theme = TestBed.inject(ThemeService);
    theme.accent.set('emerald');
    TestBed.tick();
    expect(root.dataset['accent']).toBe('emerald');
    expect(storage.get('accent', '')).toBe('emerald');

    theme.accent.set('orange');
    TestBed.tick();
    expect(root.dataset['accent']).toBeUndefined();
  });

  it('applies the compact density', () => {
    const theme = TestBed.inject(ThemeService);
    theme.density.set('compact');
    TestBed.tick();
    expect(root.dataset['density']).toBe('compact');
    theme.density.set('comfortable');
    TestBed.tick();
    expect(root.dataset['density']).toBeUndefined();
  });

  it('ignores an unknown saved accent', () => {
    storage.set('accent', 'neon');
    expect(TestBed.inject(ThemeService).accent()).toBe('orange');
  });
});
