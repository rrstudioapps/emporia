import { DOCUMENT, Injectable, computed, effect, inject, signal } from '@angular/core';
import { storage } from '../storage/local-storage';

export type ThemePreference = 'light' | 'dark' | 'system';

/** Accent presets defined in styles.css (`:root[data-accent=…]`); orange is the default. */
export const ACCENTS = ['orange', 'indigo', 'blue', 'emerald', 'violet', 'rose'] as const;
export type Accent = (typeof ACCENTS)[number];

export type Density = 'comfortable' | 'compact';

/**
 * Owns the look of the app: light/dark (following the OS when the preference is `system`),
 * accent color and density. Everything is persisted and applied as a class / data attributes
 * on <html>; index.html applies the saved values before Angular boots, so there is no flash.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly media = this.document.defaultView?.matchMedia('(prefers-color-scheme: dark)');
  private readonly systemDark = signal(this.media?.matches ?? false);

  readonly preference = signal<ThemePreference>(storage.get('theme', 'system'));
  readonly isDark = computed(() =>
    this.preference() === 'system' ? this.systemDark() : this.preference() === 'dark',
  );
  readonly accent = signal<Accent>(validAccent(storage.get('accent', 'orange')));
  readonly density = signal<Density>(storage.get<Density>('density', 'comfortable') === 'compact' ? 'compact' : 'comfortable');

  constructor() {
    this.media?.addEventListener('change', (e) => this.systemDark.set(e.matches));

    effect(() => {
      this.document.documentElement.classList.toggle('dark', this.isDark());
      storage.set('theme', this.preference());
    });

    effect(() => {
      const root = this.document.documentElement;
      if (this.accent() === 'orange') delete root.dataset['accent'];
      else root.dataset['accent'] = this.accent();
      storage.set('accent', this.accent());
    });

    effect(() => {
      const root = this.document.documentElement;
      if (this.density() === 'compact') root.dataset['density'] = 'compact';
      else delete root.dataset['density'];
      storage.set('density', this.density());
    });
  }

  setPreference(pref: ThemePreference): void {
    this.preference.set(pref);
  }

  toggle(): void {
    this.preference.set(this.isDark() ? 'light' : 'dark');
  }
}

function validAccent(value: string): Accent {
  return (ACCENTS as readonly string[]).includes(value) ? (value as Accent) : 'orange';
}
