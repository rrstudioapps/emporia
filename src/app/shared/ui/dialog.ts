import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, inject, input, output } from '@angular/core';
import { Icon } from './icon';

/**
 * Modal dialog. Render it inside an @if; project the body and put action
 * buttons in an element with the `dialog-actions` attribute.
 */
@Component({
  selector: 'app-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <div class="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" (click)="closed.emit()">
      <div
        class="card max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto shadow-2xl"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="title()"
        tabindex="-1"
        (click)="$event.stopPropagation()"
      >
        <div class="flex items-start justify-between gap-4 p-5 pb-0">
          <h2 class="text-base font-semibold">{{ title() }}</h2>
          <button type="button" class="btn-icon -mt-1.5 -mr-1.5" (click)="closed.emit()" aria-label="Close">
            <app-icon name="x" />
          </button>
        </div>
        <div class="p-5 text-sm text-ink-2"><ng-content /></div>
        <div class="flex justify-end gap-2 border-t border-line px-5 py-4">
          <ng-content select="[dialog-actions]" />
        </div>
      </div>
    </div>
  `,
})
export class Dialog {
  readonly title = input.required<string>();
  readonly closed = output<void>();

  constructor() {
    // Move focus into the dialog for keyboard and screen-reader users.
    const host = inject<ElementRef<HTMLElement>>(ElementRef);
    afterNextRender(() => host.nativeElement.querySelector<HTMLElement>('[role=dialog]')?.focus());
  }
}
