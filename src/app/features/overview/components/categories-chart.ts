import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Chart } from '../../../shared/charts/chart';
import { ChartThemeService } from '../../../shared/charts/chart-theme.service';
import { formatPrice, formatPriceCompact } from '../../../shared/utils/money';
import { CategoryRevenue } from '../data-access/overview.models';

/** Horizontal bars: sales per product category. */
@Component({
  selector: 'app-categories-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Chart],
  template: `<app-chart [options]="options()" height="300px" [label]="summary()" />`,
})
export class CategoriesChart {
  private readonly chartTheme = inject(ChartThemeService);
  readonly data = input<CategoryRevenue[]>();

  protected readonly summary = computed(() => {
    const data = this.data();
    if (!data?.length) return 'Sales by product category';
    return `Sales by product category: ${data.map((c) => `${c.category} ${formatPrice(c.revenue)}`).join(', ')}.`;
  });

  protected readonly options = computed(() => {
    const data = this.data();
    if (!data) return null;
    const color = this.chartTheme.palette().series[0];
    // The category axis runs top to bottom: the first (the largest) at the top.
    return {
      grid: { left: 8, right: 16, top: 8, bottom: 8 },
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: (v: number) => formatPrice(v) },
      xAxis: { type: 'value', axisLabel: { formatter: (v: number) => formatPriceCompact(v), hideOverlap: true } },
      yAxis: { type: 'category', inverse: true, data: data.map((c) => c.category) },
      series: [{ name: 'Sales', type: 'bar', data: data.map((c) => c.revenue), itemStyle: { color, borderRadius: [0, 4, 4, 0] } }],
    };
  });
}
