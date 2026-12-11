import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

/** Compact button group, two-way bound: <app-segmented [options]="…" [(value)]="sig" />. */
@Component({
  selector: 'app-segmented',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex rounded-lg border border-line bg-surface p-0.5', role: 'radiogroup' },
  template: `
    @for (opt of options(); track opt.value) {
      <button
        type="button"
        role="radio"
        [attr.aria-checked]="opt.value === value()"
        class="h-8 cursor-pointer rounded-md px-3 text-xs font-medium transition-colors"
        [class]="opt.value === value() ? 'bg-surface-2 text-ink shadow-sm' : 'text-muted hover:text-ink'"
        (click)="value.set(opt.value)"
      >
        {{ opt.label }}
      </button>
    }
  `,
})
export class Segmented<T extends string> {
  readonly options = input.required<SegmentOption<T>[]>();
  readonly value = model.required<T>();
}
