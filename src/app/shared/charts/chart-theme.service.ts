import { DOCUMENT, Injectable, computed, effect, inject, signal } from '@angular/core';
import { ThemeService } from '../../core/theme/theme.service';
import { CHART_PALETTE, ChartPalette } from './chart-palette';

/**
 * Builds the ECharts theme object from the active light/dark mode.
 * Charts receive it through <app-chart>, which re-renders on theme change.
 */
@Injectable({ providedIn: 'root' })
export class ChartThemeService {
  private readonly themeService = inject(ThemeService);

  private readonly document = inject(DOCUMENT);

  /** Active accent color (`--app-accent`), re-read when light/dark mode or preset changes. */
  private readonly accent = signal(this.readAccent());

  constructor() {
    // Created after ThemeService's effects: the attributes on <html> are already updated.
    effect(() => {
      this.themeService.isDark();
      this.themeService.accent();
      this.accent.set(this.readAccent());
    });
  }

  /** Series 0 = brand accent; the others are the palette colors, without those too close to the accent. */
  readonly palette = computed<ChartPalette>(() => {
    const base = this.themeService.isDark() ? CHART_PALETTE.dark : CHART_PALETTE.light;
    const accent = this.accent();
    const hue = hueOf(accent);
    const others = base.series.filter((c, i) => i > 0 && (hue === null || hueDistance(hueOf(c) ?? 0, hue) >= 35));
    return { ...base, series: [accent, ...others] };
  });

  private readAccent(): string {
    const view = this.document.defaultView;
    const value = view?.getComputedStyle(this.document.documentElement).getPropertyValue('--app-accent').trim();
    return value && /^#[0-9a-f]{6}$/i.test(value) ? value : CHART_PALETTE.light.series[1];
  }

  readonly theme = computed(() => {
    const p = this.palette();
    const axisCommon = {
      axisLine: { show: true, lineStyle: { color: p.axis } },
      axisTick: { show: false },
      axisLabel: { color: p.muted, fontSize: 11, margin: 12 },
      splitLine: { show: true, lineStyle: { color: p.grid, type: 'solid' as const } },
      nameTextStyle: { color: p.muted },
    };
    return {
      color: [...p.series],
      backgroundColor: 'transparent',
      textStyle: { fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif', color: p.ink2 },
      grid: { left: 8, right: 12, top: 16, bottom: 8, outerBoundsMode: 'same' as const, outerBoundsContain: 'axisLabel' as const },
      categoryAxis: { ...axisCommon, splitLine: { show: false } },
      valueAxis: { ...axisCommon, axisLine: { show: false } },
      timeAxis: { ...axisCommon, splitLine: { show: false } },
      legend: {
        textStyle: { color: p.ink2, fontSize: 12 },
        icon: 'roundRect',
        itemWidth: 10,
        itemHeight: 10,
        itemGap: 16,
      },
      tooltip: {
        backgroundColor: p.surface,
        borderColor: p.border,
        borderWidth: 1,
        padding: [8, 12],
        textStyle: { color: p.ink, fontSize: 12 },
        extraCssText: 'border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.12);',
        axisPointer: {
          lineStyle: { color: p.axis },
          crossStyle: { color: p.axis },
          shadowStyle: { color: 'rgba(127,127,127,0.08)' },
        },
      },
      line: { symbol: 'circle', symbolSize: 8, showSymbol: false, lineStyle: { width: 2 }, smooth: false },
      bar: { barMaxWidth: 28 },
    };
  });
}

function hueOf(hex: string): number | null {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return null;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b);
  return Math.min(d, 360 - d);
}
