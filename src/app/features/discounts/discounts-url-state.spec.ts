import { DISCOUNTS_URL_DEFAULTS, parseDiscountsUrlState, toDiscountsQueryParams } from './discounts-url-state';

describe('discounts url state', () => {
  it('falls back to the defaults for missing or invalid params', () => {
    expect(parseDiscountsUrlState({})).toEqual(DISCOUNTS_URL_DEFAULTS);
    expect(parseDiscountsUrlState({ status: 'nope', sort: 'price', page: '-3', size: '7' })).toEqual(DISCOUNTS_URL_DEFAULTS);
  });

  it('reads and writes every filter', () => {
    const params = { q: 'black', status: 'expired', sort: '-usage', page: '2', size: '10' };
    const state = parseDiscountsUrlState(params);
    expect(state).toEqual({
      tab: 'expired',
      search: 'black',
      sort: { field: 'usage', direction: 'desc' },
      page: 2,
      pageSize: 10,
    });
    expect(toDiscountsQueryParams(state)).toEqual(params);
  });

  it('leaves the defaults out of the URL', () => {
    expect(toDiscountsQueryParams(DISCOUNTS_URL_DEFAULTS)).toEqual({});
  });
});
