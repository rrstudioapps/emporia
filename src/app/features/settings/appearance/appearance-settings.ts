import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { API_MODE } from '../../../core/api/api.config';
import { mockSettings, updateMockSettings } from '../../../core/mock/mock-settings';
import { Accent, Density, ThemePreference, ThemeService } from '../../../core/theme/theme.service';
import { LayoutService } from '../../../layout/layout.service';
import { Icon, IconName } from '../../../shared/ui/icon';
import { SettingsCard } from '../settings-card';

/** Applies instantly — preferences are stored locally by ThemeService / LayoutService. */
@Component({
  selector: 'app-appearance-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, SettingsCard],
  template: `
    <div class="space-y-6">
      <app-settings-card title="Theme" description="Pick a theme or follow your operating system.">
        <div class="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Theme">
          @for (opt of themes; track opt.value) {
            <button
              type="button"
              role="radio"
              [attr.aria-checked]="theme.preference() === opt.value"
              class="cursor-pointer overflow-hidden rounded-xl border text-left transition-colors"
              [class]="
                theme.preference() === opt.value
                  ? 'border-accent ring-1 ring-accent'
                  : 'border-line hover:border-muted'
              "
              (click)="theme.setPreference(opt.value)"
            >
              <!-- Mini preview -->
              <div class="flex h-24 gap-2 p-3" [class]="opt.preview">
                <div class="w-1/4 rounded-md" [class]="opt.panel"></div>
                <div class="flex flex-1 flex-col gap-2">
                  <div class="h-3 w-2/3 rounded" [class]="opt.panel"></div>
                  <div class="flex-1 rounded-md" [class]="opt.panel"></div>
                </div>
              </div>
              <div
                class="flex items-center gap-2 border-t border-line px-3 py-2.5 text-sm font-medium"
              >
                <app-icon [name]="opt.icon" [size]="16" />
                {{ opt.label }}
                @if (theme.preference() === opt.value) {
                  <app-icon name="circle-check" [size]="16" class="ml-auto text-accent" />
                }
              </div>
            </button>
          }
        </div>
      </app-settings-card>

      <app-settings-card title="Accent color" description="Used for buttons, links, selection and charts' highlights.">
        <div class="flex flex-wrap gap-3" role="radiogroup" aria-label="Accent color">
          @for (a of accents; track a.value) {
            <button
              type="button"
              role="radio"
              [attr.aria-checked]="theme.accent() === a.value"
              [attr.aria-label]="a.label"
              [title]="a.label"
              class="grid size-11 cursor-pointer place-items-center rounded-full border-2 transition-colors"
              [class]="theme.accent() === a.value ? 'border-ink' : 'border-transparent hover:border-line'"
              (click)="theme.accent.set(a.value)"
            >
              <span class="grid size-8 place-items-center rounded-full text-white" [style.background]="a.swatch">
                @if (theme.accent() === a.value) {
                  <app-icon name="check" [size]="16" [strokeWidth]="3" />
                }
              </span>
            </button>
          }
        </div>
      </app-settings-card>

      <app-settings-card title="Density" description="Compact fits more rows on screen.">
        <div class="grid gap-3 sm:max-w-md sm:grid-cols-2" role="radiogroup" aria-label="Density">
          @for (d of densities; track d.value) {
            <button
              type="button"
              role="radio"
              [attr.aria-checked]="theme.density() === d.value"
              class="cursor-pointer rounded-xl border p-3 text-left transition-colors"
              [class]="theme.density() === d.value ? 'border-accent ring-1 ring-accent' : 'border-line hover:border-muted'"
              (click)="theme.density.set(d.value)"
            >
              <span class="flex items-center gap-2 text-sm font-medium">
                {{ d.label }}
                @if (theme.density() === d.value) {
                  <app-icon name="circle-check" [size]="16" class="ml-auto text-accent" />
                }
              </span>
              <span class="mt-1 block text-xs text-muted">{{ d.hint }}</span>
            </button>
          }
        </div>
      </app-settings-card>

      <app-settings-card title="Layout">
        <div class="flex items-start justify-between gap-6">
          <label for="collapsed" class="cursor-pointer">
            <span class="block text-sm font-medium">Compact sidebar</span>
            <span class="block text-xs text-muted"
              >Show icons only in the navigation on large screens.</span
            >
          </label>
          <input
            id="collapsed"
            type="checkbox"
            class="switch mt-0.5"
            [checked]="layout.collapsed()"
            (change)="layout.collapsed.set($any($event.target).checked)"
          />
        </div>
      </app-settings-card>

      @if (mockMode) {
        <app-settings-card
          title="Mock API"
          description="The demo runs on in-browser data. Simulate a real network to see loading and error states."
        >
          <div class="space-y-5">
            <div class="flex items-start justify-between gap-6">
              <label for="slow-network" class="cursor-pointer">
                <span class="block text-sm font-medium">Simulate slow network</span>
                <span class="block text-xs text-muted"
                  >Requests take 1.5–3 seconds, so skeletons stay on screen.</span
                >
              </label>
              <input
                id="slow-network"
                type="checkbox"
                class="switch mt-0.5"
                [checked]="mock().slowNetwork"
                (change)="update({ slowNetwork: $any($event.target).checked })"
              />
            </div>
            <div class="flex items-start justify-between gap-6">
              <label for="fail-requests" class="cursor-pointer">
                <span class="block text-sm font-medium">Simulate API errors</span>
                <span class="block text-xs text-muted"
                  >Every data request fails, so pages show their error state and Retry button.
                  Sign-in keeps working.</span
                >
              </label>
              <input
                id="fail-requests"
                type="checkbox"
                class="switch mt-0.5"
                [checked]="mock().failRequests"
                (change)="update({ failRequests: $any($event.target).checked })"
              />
            </div>
          </div>
        </app-settings-card>
      }
    </div>
  `,
})
export class AppearanceSettings {
  protected readonly theme = inject(ThemeService);
  protected readonly layout = inject(LayoutService);
  protected readonly mockMode = inject(API_MODE) === 'mock';

  /** Swatches show the light-mode accent of each preset (see styles.css). */
  protected readonly accents: { value: Accent; label: string; swatch: string }[] = [
    { value: 'orange', label: 'Orange', swatch: '#c2410c' },
    { value: 'indigo', label: 'Indigo', swatch: '#4f46e5' },
    { value: 'blue', label: 'Blue', swatch: '#2563eb' },
    { value: 'emerald', label: 'Emerald', swatch: '#047857' },
    { value: 'violet', label: 'Violet', swatch: '#7c3aed' },
    { value: 'rose', label: 'Rose', swatch: '#be123c' },
  ];
  protected readonly densities: { value: Density; label: string; hint: string }[] = [
    { value: 'comfortable', label: 'Comfortable', hint: 'Default spacing, easier to scan.' },
    { value: 'compact', label: 'Compact', hint: 'Shorter rows and controls.' },
  ];
  protected readonly mock = mockSettings;
  protected readonly update = updateMockSettings;

  protected readonly themes: {
    value: ThemePreference;
    label: string;
    icon: IconName;
    preview: string;
    panel: string;
  }[] = [
    { value: 'light', label: 'Light', icon: 'sun', preview: 'bg-slate-100', panel: 'bg-white' },
    { value: 'dark', label: 'Dark', icon: 'moon', preview: 'bg-slate-950', panel: 'bg-slate-800' },
    {
      value: 'system',
      label: 'System',
      icon: 'monitor',
      preview: 'bg-gradient-to-r from-slate-100 from-50% to-slate-950 to-50%',
      panel: 'bg-slate-400/40',
    },
  ];
}
