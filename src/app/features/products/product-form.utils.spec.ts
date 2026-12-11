import {
  OptionDraft,
  VariantRow,
  combinations,
  effectiveSku,
  proposedSku,
  syncRows,
  toProductInput,
  EMPTY_PRODUCT_FORM,
  rowTitle,
  emptyRow,
} from './product-form.utils';

const size: OptionDraft = { id: 'o1', name: 'Size', values: ['S', 'M'], draft: '' };
const color: OptionDraft = { id: 'o2', name: 'Color', values: ['Red', 'Dark Blue'], draft: '' };

describe('product form helpers', () => {
  it('generates every combination in option order', () => {
    expect(combinations([size, color]).map((c) => `${c['o1']}/${c['o2']}`)).toEqual([
      'S/Red',
      'S/Dark Blue',
      'M/Red',
      'M/Dark Blue',
    ]);
    expect(combinations([])).toEqual([{}]);
  });

  it('proposes SKUs from the base SKU and the values', () => {
    const rows = syncRows([size, color], [emptyRow()], new Set());
    expect(rows).toHaveLength(4);
    expect(proposedSku('tee-001', [size, color], rows[1])).toBe('TEE-001-S-DARKBLUE');
    // Without options the single variant has the product SKU, without suffixes.
    expect(effectiveSku('tee-001', [], { values: {}, sku: null, price: '', stock: '0' })).toBe('TEE-001');
    expect(effectiveSku('tee-001', [size, color], rows[1])).toBe('TEE-001-S-DARKBLUE');
    expect(effectiveSku('tee-001', [size, color], { ...rows[1], sku: 'custom-1' })).toBe('CUSTOM-1');
    expect(rowTitle([size, color], rows[1])).toBe('S / Dark Blue');
  });

  it('keeps what was typed when options change, drops what no longer exists and skips removed combos', () => {
    let rows = syncRows([size], [emptyRow()], new Set());
    rows = rows.map((r) => (r.values['o1'] === 'M' ? { ...r, stock: '12', price: '19.90', sku: 'MY-M' } : r));
    // A value is added: M stays as it was, L is new.
    const withL = { ...size, values: ['S', 'M', 'L'] };
    rows = syncRows([withL], rows, new Set());
    expect(rows.map((r) => r.values['o1'])).toEqual(['S', 'M', 'L']);
    expect(rows[1]).toMatchObject({ stock: '12', price: '19.90', sku: 'MY-M' });
    expect(rows[2]).toMatchObject({ stock: '0', sku: null });
    // S is removed.
    rows = syncRows([{ ...withL, values: ['M', 'L'] }], rows, new Set());
    expect(rows.map((r) => r.values['o1'])).toEqual(['M', 'L']);
    // A combination removed by hand does not come back.
    const removed = new Set(['o1=L']);
    expect(syncRows([{ ...withL, values: ['M', 'L'] }], rows, removed).map((r) => r.values['o1'])).toEqual(['M']);
  });

  it('adding a second option moves the existing stock to the first combination that contains it', () => {
    let rows = syncRows([size], [emptyRow()], new Set());
    rows = rows.map((r) => (r.values['o1'] === 'S' ? { ...r, stock: '7' } : r));
    const next = syncRows([size, { ...color, values: ['Red'] }], rows, new Set());
    expect(next.map((r) => [r.values['o1'], r.values['o2'], r.stock])).toEqual([
      ['S', 'Red', '7'],
      ['M', 'Red', '0'],
    ]);
  });

  it('an option without values does not produce combinations', () => {
    const empty: OptionDraft = { id: 'o2', name: 'Color', values: [], draft: '' };
    expect(syncRows([size, empty], [emptyRow()], new Set())).toHaveLength(2);
  });

  it('without options there is a single default variant carrying the stock', () => {
    const rows = syncRows([], [{ values: { o1: 'S' }, sku: 'X', price: '', stock: '5' } as VariantRow], new Set());
    expect(rows).toEqual([{ values: {}, sku: null, price: '', stock: '5' }]);
  });

  it('builds the request in cents with the option names as keys', () => {
    const rows = syncRows([size], [emptyRow()], new Set()).map((r, i) => ({ ...r, stock: String(i + 3), price: i ? '31.50' : '' }));
    const input = toProductInput(
      { ...EMPTY_PRODUCT_FORM, name: ' Tee ', category: 'Apparel', price: '29,90', compareAtPrice: '', cost: '10', sku: 'tee-1' },
      [size],
      rows,
    );
    expect(input).toMatchObject({ name: ' Tee ', price: 2990, compareAtPrice: null, cost: 1000, sku: 'tee-1' });
    expect(input.options).toEqual([{ name: 'Size', values: ['S', 'M'] }]);
    expect(input.variants).toEqual([
      { sku: 'TEE-1-S', options: { Size: 'S' }, price: null, stock: 3 },
      { sku: 'TEE-1-M', options: { Size: 'M' }, price: 3150, stock: 4 },
    ]);
  });
});
