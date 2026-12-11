/**
 * Chart colors. Categorical slots are assigned in this fixed order and were
 * validated for color-vision deficiency separation; each mode has its own steps.
 * The first series is replaced by the theme accent; the colors here remain for the other series.
 */
export const CHART_PALETTE = {
  light: {
    series: ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'],
    sequential: ['#e8f1fd', '#b7d3f6', '#86b6ef', '#5598e7', '#2a78d6', '#1c5cab', '#104281'],
    ink: '#0f1419',
    ink2: '#475467',
    muted: '#636b7a',
    grid: '#eceef2',
    axis: '#d0d5dd',
    surface: '#ffffff',
    border: '#e4e7ec',
  },
  dark: {
    series: ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#008300', '#9085e9', '#e66767'],
    sequential: ['#13233b', '#104281', '#184f95', '#256abf', '#3987e5', '#6da7ec', '#9ec5f4'],
    ink: '#eef0f4',
    ink2: '#b4bac6',
    muted: '#858d9b',
    grid: '#20242d',
    axis: '#323845',
    surface: '#1a1e27',
    border: '#2c3240',
  },
} as const;

type PaletteMode = (typeof CHART_PALETTE)['light' | 'dark'];
/** Active palette: `series[0]` is the theme accent (see ChartThemeService), the rest comes from CHART_PALETTE. */
export type ChartPalette = Omit<PaletteMode, 'series'> & { series: readonly string[] };
