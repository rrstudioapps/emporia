import { fmt } from './format';

describe('fmt', () => {
  it('formats currency with and without cents', () => {
    expect(fmt.currency(1234.56)).toBe('$1,235');
    expect(fmt.currencyCents(1234.5)).toBe('$1,234.50');
    expect(fmt.currencyCompact(184_920)).toBe('$184.9K');
  });

  it('formats numbers and percentages', () => {
    expect(fmt.number(12345.6)).toBe('12,346');
    expect(fmt.numberCompact(1_500_000)).toBe('1.5M');
    expect(fmt.percent(3.14159, 2)).toBe('3.14%');
    expect(fmt.signedPercent(8.4)).toBe('+8.4%');
    expect(fmt.signedPercent(-2)).toBe('-2.0%');
    expect(fmt.signedPercent(0)).toBe('0.0%');
    expect(fmt.points(0.314)).toBe('0.31 pp');
    expect(fmt.signedPoints(-0.3)).toBe('-0.30 pp');
  });

  it('describes recent times relatively', () => {
    const ago = (seconds: number) => new Date(Date.now() - seconds * 1000).toISOString();
    expect(fmt.relative(ago(10))).toBe('just now');
    expect(fmt.relative(ago(5 * 60))).toBe('5 min ago');
    expect(fmt.relative(ago(3 * 3600))).toBe('3 h ago');
    expect(fmt.relative(ago(2 * 86400))).toBe('2 d ago');
  });
});
