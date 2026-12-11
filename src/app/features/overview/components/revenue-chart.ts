import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Chart } from '../../../shared/charts/chart';
import { ChartThemeService } from '../../../shared/charts/chart-theme.service';
import { fmt } from '../../../shared/utils/format';
import { formatPrice, formatPriceCompact } from '../../../shared/utils/money';
import { RevenuePoint } from '../data-access/overview.models';

/** Revenue over time: solid line for the period, dashed for the previous one. */
@Component({
  selector: 'app-revenue-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Chart],
  template: `<app-chart [options]="options()" height="300px" [label]="summary()" />`,
})
export class RevenueChart {
  private readonly chartTheme = inject(ChartThemeService);
  readonly data = input<RevenuePoint[]>();
  readonly granularity = input<'day' | 'week'>('day');

  /** Text summary for screen reader users. */
  protected readonly summary = computed(() => {
    const data = this.data();
    if (!data?.length) return 'Revenue over time';
    const total = data.reduce((s, p) => s + p.revenue, 0);
    const best = data.reduce((a, b) => (b.revenue > a.revenue ? b : a));
    const unit = this.granularity() === 'day' ? 'day' : 'week';
    return `Revenue over time, by ${unit}, compared with the previous period. Total ${formatPrice(total)}; best ${unit} starts ${fmt.day(best.date + 'T12:00:00Z')} with ${formatPrice(best.revenue)}.`;
  });

  protected readonly options = computed(() => {
    const data = this.data();
    if (!data) return null;
    const p = this.chartTheme.palette();
    const color = p.series[0];
    const weekly = this.granularity() === 'week';
    const label = (iso: string) => (weekly ? 'Week of ' : '') + fmt.day(iso + 'T12:00:00Z');
    return {
      legend: { top: 0, left: 0 },
      grid: { top: 40 },
      tooltip: {
        trigger: 'axis',
        valueFormatter: (v: number) => formatPrice(v),
      },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: data.map((d) => label(d.date)),
        axisLabel: { hideOverlap: true, alignMinLabel: 'left', alignMaxLabel: 'right' },
      },
      yAxis: { type: 'value', axisLabel: { formatter: (v: number) => formatPriceCompact(v) } },
      series: [
        {
          name: 'Revenue',
          type: 'line',
          data: data.map((d) => d.revenue),
          lineStyle: { color, width: 2 },
          itemStyle: { color },
          areaStyle: { color: color + '1a' },
          z: 3,
        },
        {
          name: 'Previous period',
          type: 'line',
          data: data.map((d) => d.previousRevenue),
          lineStyle: { color: p.muted, width: 1.5, type: 'dashed' },
          itemStyle: { color: p.muted },
          z: 2,
        },
      ],
    };
  });
}
