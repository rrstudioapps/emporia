import { Provider } from '@angular/core';
import { provideEchartsCore } from 'ngx-echarts';

/** Registers ngx-echarts with the lazily-loaded, tree-shaken ECharts core. */
export function provideCharts(): Provider {
  return provideEchartsCore({
    echarts: () => import('./echarts-setup').then((m) => m.default),
  });
}
