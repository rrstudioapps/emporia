import { PRODUCTS_URL_DEFAULTS, parseProductsUrlState, toProductsQueryParams } from './products-url-state';

describe('products URL state', () => {
  it('falls back to the defaults for missing or invalid params', () => {
    expect(parseProductsUrlState({})).toEqual(PRODUCTS_URL_DEFAULTS);
    expect(
      parseProductsUrlState({ status: 'nope', stock: 'x', sort: '-bogus', page: '-3', size: '7' }),
    ).toEqual(PRODUCTS_URL_DEFAULTS);
  });

  it('reads every param', () => {
    expect(
      parseProductsUrlState({ q: ' tee ', status: 'draft', category: 'Home', stock: 'low', sort: '-price', page: '3', size: '25' }),
    ).toEqual({
      tab: 'draft',
      search: 'tee',
      category: 'Home',
      stock: 'low',
      sort: { field: 'price', direction: 'desc' },
      page: 3,
      pageSize: 25,
    });
  });

  it('writes only what differs from the defaults and round-trips', () => {
    expect(toProductsQueryParams(PRODUCTS_URL_DEFAULTS)).toEqual({});
    const state = { ...PRODUCTS_URL_DEFAULTS, tab: 'archived' as const, stock: 'out' as const, sort: { field: 'sold' as const, direction: 'desc' as const }, page: 2 };
    const params = toProductsQueryParams(state);
    expect(params).toEqual({ status: 'archived', stock: 'out', sort: '-sold', page: '2' });
    expect(parseProductsUrlState(params)).toEqual(state);
  });
});
