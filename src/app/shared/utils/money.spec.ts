import { centsToInput, formatPrice, inputToCents } from './money';

describe('money', () => {
  it('formats cents as euro prices', () => {
    expect(formatPrice(12990)).toBe('€129.90');
    expect(formatPrice(0)).toBe('€0.00');
    expect(formatPrice(123456789)).toBe('€1,234,567.89');
  });

  it('converts between cents and the text of an input', () => {
    expect(centsToInput(12990)).toBe('129.90');
    expect(inputToCents('129.90')).toBe(12990);
    expect(inputToCents(' 129,9 ')).toBe(12990);
    expect(inputToCents('0.07')).toBe(7);
    expect(inputToCents('abc')).toBeNaN();
    expect(inputToCents('1.234')).toBeNaN();
    expect(inputToCents('-5')).toBeNaN();
  });
});
