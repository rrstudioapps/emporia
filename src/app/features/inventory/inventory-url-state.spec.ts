import {
  INVENTORY_URL_DEFAULTS,
  parseInventoryUrlState,
  toInventoryQueryParams,
} from './inventory-url-state';

describe('inventory url state', () => {
  it('falls back to the defaults for missing or invalid params', () => {
    expect(parseInventoryUrlState({})).toEqual(INVENTORY_URL_DEFAULTS);
    expect(parseInventoryUrlState({ level: 'nope', sort: 'price', page: '-3', size: '7' })).toEqual(INVENTORY_URL_DEFAULTS);
  });

  it('reads and writes every filter', () => {
    const params = { q: 'tee', level: 'low', category: 'Apparel', product: 'prd_001', sort: '-available', page: '3', size: '25' };
    const state = parseInventoryUrlState(params);
    expect(state).toEqual({
      tab: 'low',
      search: 'tee',
      category: 'Apparel',
      product: 'prd_001',
      sort: { field: 'available', direction: 'desc' },
      page: 3,
      pageSize: 25,
    });
    expect(toInventoryQueryParams(state)).toEqual(params);
  });

  it('leaves the defaults out of the URL', () => {
    expect(toInventoryQueryParams(INVENTORY_URL_DEFAULTS)).toEqual({});
  });
});
