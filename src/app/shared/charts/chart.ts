import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import type { EChartsCoreOption } from 'echarts/core';
import { NgxEchartsDirective } from 'ngx-echarts';
import { ChartThemeService } from './chart-theme.service';

/**
 * Themed ECharts wrapper. Shows a skeleton until options are available,
 * re-renders automatically when the app switches between light and dark.
 * `contain: inline-size` keeps the drawn canvas out of the layout's width: without it, after a
 * wider viewport (phone rotated to landscape and back) the canvas held its card wide, the card
 * never shrank and the chart was never told to resize.
 */
@Component({
  selector: 'app-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgxEchartsDirective],
  host: { class: 'block' },
  template: `
    @if (options(); as opts) {
      <div
        echarts
        role="img"
        [attr.aria-label]="label()"
        [options]="opts"
        [theme]="chartTheme.theme()"
        [autoResize]="true"
        [style.height]="height()"
        class="w-full overflow-hidden [contain:inline-size]"
      ></div>
    } @else {
      <div class="w-full animate-pulse rounded-lg bg-surface-2" [style.height]="height()"></div>
    }
  `,
})
export class Chart {
  protected readonly chartTheme = inject(ChartThemeService);

  readonly options = input<EChartsCoreOption | null | undefined>();
  readonly height = input('300px');
  /** Accessible description of what the chart shows. */
  readonly label = input('Chart');
}
