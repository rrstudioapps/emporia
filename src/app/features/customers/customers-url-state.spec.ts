import { CUSTOMERS_URL_DEFAULTS, parseCustomersUrlState, toCustomersQueryParams } from './customers-url-state';

describe('customers url state', () => {
  it('falls back to the defaults for missing or invalid params', () => {
    expect(parseCustomersUrlState({})).toEqual(CUSTOMERS_URL_DEFAULTS);
    expect(parseCustomersUrlState({ segment: 'nope', country: 'ITALY', sort: 'price', page: '-3', size: '7' })).toEqual(
      CUSTOMERS_URL_DEFAULTS,
    );
  });

  it('reads and writes every filter', () => {
    const params = { q: 'anna', segment: 'vip', country: 'DE', sort: '-spent', page: '3', size: '25' };
    const state = parseCustomersUrlState(params);
    expect(state).toEqual({
      tab: 'vip',
      search: 'anna',
      country: 'DE',
      sort: { field: 'spent', direction: 'desc' },
      page: 3,
      pageSize: 25,
    });
    expect(toCustomersQueryParams(state)).toEqual(params);
  });

  it('leaves the defaults out of the URL', () => {
    expect(toCustomersQueryParams(CUSTOMERS_URL_DEFAULTS)).toEqual({});
  });
});
