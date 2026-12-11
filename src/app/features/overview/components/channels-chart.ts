import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Chart } from '../../../shared/charts/chart';
import { ChartThemeService } from '../../../shared/charts/chart-theme.service';
import { formatPrice } from '../../../shared/utils/money';
import { CHANNEL_LABELS } from '../../orders/data-access/orders.models';
import { ChannelRevenue } from '../data-access/overview.models';

/** Ring with revenue per sales channel, plus a legend with amounts and shares. */
@Component({
  selector: 'app-channels-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Chart],
  template: `
    <div class="relative">
      <app-chart [options]="options()" height="190px" [label]="summary()" />
      @if (total(); as t) {
        <div class="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p class="text-xs text-muted">Revenue</p>
            <p class="text-lg font-semibold">{{ t }}</p>
          </div>
        </div>
      }
    </div>
    <ul class="mt-4 space-y-2.5" aria-label="Revenue by channel">
      @for (row of rows(); track row.channel) {
        <li class="flex items-center gap-3 text-sm">
          <span class="size-2.5 shrink-0 rounded-sm" [style.background]="row.color"></span>
          <span class="min-w-0 flex-1 truncate text-ink-2">{{ row.name }}</span>
          <span class="tabular text-muted">{{ row.share }}</span>
          <span class="tabular w-24 text-right font-medium">{{ row.amount }}</span>
        </li>
      }
    </ul>
  `,
})
export class ChannelsChart {
  private readonly chartTheme = inject(ChartThemeService);
  readonly data = input<ChannelRevenue[]>();

  private readonly sum = computed(() => (this.data() ?? []).reduce((s, r) => s + r.revenue, 0));

  protected readonly rows = computed(() => {
    const series = this.chartTheme.palette().series;
    const sum = this.sum();
    return (this.data() ?? []).map((r, i) => ({
      channel: r.channel,
      name: CHANNEL_LABELS[r.channel],
      value: r.revenue,
      amount: formatPrice(r.revenue),
      share: sum ? `${Math.round((r.revenue / sum) * 100)}%` : '0%',
      color: series[i],
    }));
  });

  protected readonly total = computed(() => (this.data() ? formatPrice(this.sum()) : null));

  protected readonly summary = computed(() => {
    const rows = this.rows();
    if (!rows.length) return 'Revenue by sales channel';
    return `Revenue by sales channel: ${rows.map((r) => `${r.name} ${r.amount} (${r.share})`).join(', ')}.`;
  });

  protected readonly options = computed(() => {
    if (!this.data()) return null;
    const surface = this.chartTheme.palette().surface;
    return {
      tooltip: { trigger: 'item', valueFormatter: (v: number) => formatPrice(v) },
      series: [
        {
          type: 'pie',
          radius: ['68%', '92%'],
          padAngle: 1,
          itemStyle: { borderRadius: 4, borderColor: surface, borderWidth: 2 },
          label: { show: false },
          emphasis: { scale: true, scaleSize: 4 },
          data: this.rows().map((r) => ({ name: r.name, value: r.value, itemStyle: { color: r.color } })),
        },
      ],
    };
  });
}
