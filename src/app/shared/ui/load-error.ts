import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon } from './icon';

/** Inline error for data that failed to load, with a Retry button (same look on every page). */
@Component({
  selector: 'app-load-error',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <div
      class="card flex items-center justify-between gap-4 border-bad/30 bg-bad-soft p-4 text-sm text-bad"
      role="alert"
    >
      <span class="flex items-center gap-2"
        ><app-icon name="circle-alert" [size]="16" /> {{ message() }}</span
      >
      <button type="button" class="btn-secondary shrink-0" (click)="retry.emit()">Retry</button>
    </div>
  `,
})
export class LoadError {
  readonly message = input.required<string>();
  readonly retry = output<void>();
}
