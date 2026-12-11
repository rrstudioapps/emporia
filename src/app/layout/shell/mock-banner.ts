import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { API_MODE } from '../../core/api/api.config';
import { mockSettings, updateMockSettings } from '../../core/mock/mock-settings';
import { Icon } from '../../shared/ui/icon';

/** Reminds that the mock API is simulating errors or a slow network (Settings → Appearance). */
@Component({
  selector: 'app-mock-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    @if (label(); as text) {
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-info/30 bg-info-soft px-4 py-2 text-sm text-info sm:px-6" role="status">
        <app-icon name="zap" [size]="16" />
        <span class="min-w-0 flex-1">Mock API: simulating {{ text }}.</span>
        <button type="button" class="rounded-md border border-info/40 px-2.5 py-1 font-medium hover:bg-info/10" (click)="turnOff()">
          Turn off
        </button>
      </div>
    }
  `,
})
export class MockBanner {
  private readonly mockMode = inject(API_MODE) === 'mock';

  protected readonly label = computed(() => {
    const s = mockSettings();
    if (!this.mockMode) return null;
    const parts = [s.failRequests && 'API errors', s.slowNetwork && 'a slow network'].filter(Boolean);
    return parts.length ? parts.join(' and ') : null;
  });

  protected turnOff(): void {
    updateMockSettings({ slowNetwork: false, failRequests: false });
  }
}
