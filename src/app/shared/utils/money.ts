/** Store prices: amounts in euro cents (see core/store/store.models.ts). */
const price = new Intl.NumberFormat('en', { style: 'currency', currency: 'EUR' });

/** Formats an amount in cents as a euro price, e.g. 12990 → "€129.90". */
export function formatPrice(cents: number): string {
  return price.format(cents / 100);
}

/** Amount in cents → decimal string for an input field, e.g. 12990 → "129.90". */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** Text typed by the user ("129,90" or "129.90") → whole cents; NaN if it is not a number. */
export function inputToCents(value: string): number {
  const text = value.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return Number.NaN;
  return Math.round(Number(text) * 100);
}

const priceCompact = new Intl.NumberFormat('en', { style: 'currency', currency: 'EUR', notation: 'compact', maximumFractionDigits: 1 });

/** Amount in cents in short form for chart axes, e.g. 1250000 → "€12.5K". */
export function formatPriceCompact(cents: number): string {
  return priceCompact.format(cents / 100);
}
