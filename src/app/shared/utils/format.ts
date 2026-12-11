/**
 * Number/date formatting helpers shared by templates and chart formatters.
 * Change LOCALE / CURRENCY to localize the whole dashboard.
 */
export const LOCALE = 'en-US';
export const CURRENCY = 'USD';

const currency0 = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: CURRENCY, maximumFractionDigits: 0 });
const currency2 = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: CURRENCY, minimumFractionDigits: 2 });
const currencyCompact = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: CURRENCY,
  notation: 'compact',
  maximumFractionDigits: 1,
});
const number0 = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
const numberCompact = new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 1 });

export const fmt = {
  currency: (v: number) => currency0.format(v),
  currencyCents: (v: number) => currency2.format(v),
  currencyCompact: (v: number) => currencyCompact.format(v),
  number: (v: number) => number0.format(v),
  numberCompact: (v: number) => numberCompact.format(v),
  percent: (v: number, digits = 1) => `${v.toFixed(digits)}%`,
  signedPercent: (v: number, digits = 1) => `${v > 0 ? '+' : ''}${v.toFixed(digits)}%`,
  /** Percentage points, for changes of a rate (2.4% → 2.1% is −0.3 pp, not −12.5%). */
  points: (v: number, digits = 2) => `${v.toFixed(digits)} pp`,
  signedPoints: (v: number, digits = 2) => `${v > 0 ? '+' : ''}${v.toFixed(digits)} pp`,
  month: (iso: string) => new Date(iso).toLocaleDateString(LOCALE, { month: 'short', year: '2-digit' }),
  monthLong: (iso: string) => new Date(iso).toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' }),
  day: (iso: string) => new Date(iso).toLocaleDateString(LOCALE, { month: 'short', day: 'numeric' }),
  date: (iso: string) =>
    new Date(iso).toLocaleDateString(LOCALE, { month: 'short', day: 'numeric', year: 'numeric' }),
  relative: (iso: string) => {
    const diff = (Date.now() - new Date(iso).getTime()) / 1000;
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
    if (diff < 86400 * 30) return `${Math.floor(diff / 86400)} d ago`;
    return fmt.date(iso);
  },
};
