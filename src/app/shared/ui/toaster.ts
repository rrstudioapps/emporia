import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Icon, IconName } from './icon';
import { ToastKind, ToastService } from './toast.service';

const ICON: Record<ToastKind, { icon: IconName; cls: string }> = {
  success: { icon: 'circle-check', cls: 'text-good' },
  error: { icon: 'circle-alert', cls: 'text-bad' },
  info: { icon: 'circle-alert', cls: 'text-info' },
};

@Component({
  selector: 'app-toaster',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  host: {
    class: 'pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex flex-col items-end gap-2 sm:left-auto',
    'aria-live': 'polite',
  },
  template: `
    @for (toast of toasts.toasts(); track toast.id) {
      <div class="card pointer-events-auto flex w-full max-w-sm items-start gap-3 p-4 shadow-lg" role="status">
        <app-icon [name]="meta[toast.kind].icon" [class]="meta[toast.kind].cls" />
        <p class="flex-1 text-sm">{{ toast.message }}</p>
        <button type="button" class="text-muted hover:text-ink" (click)="toasts.dismiss(toast.id)" aria-label="Dismiss">
          <app-icon name="x" [size]="16" />
        </button>
      </div>
    }
  `,
})
export class Toaster {
  protected readonly toasts = inject(ToastService);
  protected readonly meta = ICON;
}
