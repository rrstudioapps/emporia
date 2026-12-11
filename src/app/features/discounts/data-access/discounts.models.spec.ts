import {
  DiscountDescription,
  describeDiscount,
  discountConditions,
  discountPeriod,
  discountValueLabel,
} from './discounts.models';
import { generateCode, normalizeCode, validateCode } from './discounts.validation';

const NOW = Date.parse('2026-11-15T12:00:00Z');

const base: DiscountDescription = {
  type: 'percent',
  value: 15,
  scope: 'all',
  categories: [],
  productNames: [],
  minSubtotal: null,
  minQuantity: null,
  usageLimit: null,
  oncePerCustomer: false,
  startsAt: null,
  endsAt: null,
};

describe('discount descriptions', () => {
  it('labels the value', () => {
    expect(discountValueLabel('percent', 15)).toBe('15% off');
    expect(discountValueLabel('fixed', 1000)).toBe('€10.00 off');
    expect(discountValueLabel('free_shipping', 0)).toBe('Free shipping');
    expect(discountValueLabel('percent', null)).toBe('–% off');
  });

  it('writes the readable summary with category, minimum, limit and dates', () => {
    const text = describeDiscount(
      {
        ...base,
        scope: 'categories',
        categories: ['Apparel'],
        minSubtotal: 5000,
        usageLimit: 100,
        startsAt: '2026-11-20T00:00:00Z',
        endsAt: '2026-12-01T23:59:59Z',
      },
      NOW,
    );
    expect(text).toBe('15% off Apparel · min. €50.00 · 100 uses · Nov 20 – Dec 1');
  });

  it('asks for a value when it is empty', () => {
    expect(describeDiscount({ ...base, value: null }, NOW)).toBe('Enter a percentage to preview the discount');
  });

  it('describes the whole store, quantities, once per customer and open dates', () => {
    expect(describeDiscount(base, NOW)).toBe('15% off the whole store');
    expect(describeDiscount({ ...base, minQuantity: 3, oncePerCustomer: true, startsAt: '2026-11-20T00:00:00Z' }, NOW)).toBe(
      '15% off the whole store · min. 3 items · once per customer · From Nov 20',
    );
    expect(describeDiscount({ ...base, type: 'free_shipping', value: 0, scope: 'products', productNames: ['A'] }, NOW)).toBe('Free shipping');
    expect(describeDiscount({ ...base, scope: 'products', productNames: ['Boots', 'Hat', 'Cap'] }, NOW)).toContain('3 products');
  });

  it('adds the year only when the dates are not in the current year', () => {
    expect(discountPeriod('2025-12-20T00:00:00Z', '2026-01-02T00:00:00Z', NOW)).toBe('Dec 20, 2025 – Jan 2');
    expect(discountPeriod(null, '2026-12-01T00:00:00Z', NOW)).toBe('Until Dec 1');
    expect(discountPeriod(null, null, NOW)).toBe('');
  });

  it('lists the short conditions for the table', () => {
    const d = { type: 'percent' as const, minSubtotal: 5000, minQuantity: null, oncePerCustomer: true };
    expect(discountConditions({ ...d, appliesTo: { kind: 'all', categories: [], products: [] } })).toEqual([
      'min. €50.00',
      'Once per customer',
    ]);
    expect(
      discountConditions({ ...d, appliesTo: { kind: 'categories', categories: ['Apparel', 'Shoes'], products: [] } }),
    ).toContain('Apparel and Shoes');
  });
});

describe('discount codes', () => {
  it('normalizes to capital letters, numbers and dashes', () => {
    expect(normalizeCode('save 10%!')).toBe('SAVE10');
    expect(normalizeCode('spring-15')).toBe('SPRING-15');
  });

  it('validates the code', () => {
    expect(validateCode('SPRING-15')).toBeNull();
    expect(validateCode('')).toBe('Enter a code');
    expect(validateCode('AB')).toContain('at least');
    expect(validateCode('-AB-')).toContain('single dashes');
    expect(validateCode('A'.repeat(30))).toContain('at most');
  });

  it('generates valid codes', () => {
    for (let i = 0; i < 20; i++) expect(validateCode(generateCode())).toBeNull();
  });
});
