import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { fmt } from '../utils/format';
import { Icon, IconName } from './icon';

export type DeltaUnit = 'percent' | 'points';

/**
 * KPI tile: label, headline value, delta vs previous period and a sparkline.
 * `positiveIsGood=false` flips the delta color (e.g. churn going up is bad).
 * `deltaUnit='points'` shows the delta in percentage points (for rates such as churn).
 * A delta that rounds to zero is shown as neutral: grey, no arrow.
 */
@Component({
  selector: 'app-kpi-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  host: { class: 'card flex flex-col p-5 xl:p-4 2xl:p-5' },
  template: `
    <div class="flex items-center justify-between gap-2">
      <p class="text-sm font-medium text-ink-2">{{ label() }}</p>
      <span class="grid size-8 place-items-center rounded-lg bg-accent-soft text-accent">
        <app-icon [name]="icon()" [size]="16" />
      </span>
    </div>
    <p class="mt-3 text-[28px] leading-none xl:text-2xl 2xl:text-[28px] font-semibold tracking-tight">{{ value() }}</p>
    <div class="mt-auto flex flex-wrap items-end justify-between gap-x-3 gap-y-2 pt-4">
      <p class="flex flex-wrap items-center gap-x-1.5 text-xs">
        <span
          class="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold"
          [class]="flat() ? 'bg-surface-2 text-ink-2' : good() ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad'"
        >
          @if (!flat()) {
            <app-icon [name]="delta() > 0 ? 'arrow-up-right' : 'arrow-down-right'" [size]="12" [strokeWidth]="2.5" />
          }
          {{ deltaLabel() }}
        </span>
        <span class="text-muted">{{ caption() }}</span>
      </p>
      @if (sparkPath(); as path) {
        <svg viewBox="0 0 100 32" class="h-8 w-24 shrink-0 xl:w-14 2xl:w-24 overflow-visible" preserveAspectRatio="none" aria-hidden="true">
          <path [attr.d]="path.area" class="fill-accent/10" />
          <path [attr.d]="path.line" class="stroke-accent" fill="none" stroke-width="1.75" vector-effect="non-scaling-stroke" stroke-linejoin="round" />
        </svg>
      }
    </div>
  `,
})
export class KpiCard {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly delta = input.required<number>();
  readonly caption = input('vs last month');
  readonly icon = input<IconName>('activity');
  readonly positiveIsGood = input(true);
  readonly deltaUnit = input<DeltaUnit>('percent');
  readonly spark = input<number[]>([]);

  /** Same digits as the label, so "0.0%" / "0.00 pp" is never colored as a change. */
  private readonly digits = computed(() => (this.deltaUnit() === 'points' ? 2 : 1));
  protected readonly flat = computed(() => Number(Math.abs(this.delta()).toFixed(this.digits())) === 0);
  protected readonly good = computed(() => (this.delta() > 0) === this.positiveIsGood());
  protected readonly deltaLabel = computed(() => {
    const abs = Math.abs(this.delta());
    return this.deltaUnit() === 'points' ? fmt.points(abs, this.digits()) : fmt.percent(abs, this.digits());
  });

  protected readonly sparkPath = computed(() => {
    const data = this.spark();
    if (data.length < 2) return null;
    const min = Math.min(...data);
    const max = Math.max(...data);
    const span = max - min || 1;
    const pts = data.map((v, i) => [(i / (data.length - 1)) * 100, 30 - ((v - min) / span) * 28]);
    const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ');
    return { line, area: `${line} L100 32 L0 32 Z` };
  });
}
