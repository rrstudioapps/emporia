import { ORDERS_URL_DEFAULTS, parseOrdersUrlState, toOrdersQueryParams } from './orders-url-state';

describe('orders url state', () => {
  it('falls back to the defaults for an empty or invalid query', () => {
    expect(parseOrdersUrlState({})).toEqual(ORDERS_URL_DEFAULTS);
    expect(
      parseOrdersUrlState({
        status: 'nope',
        channel: 'x',
        period: '5y',
        sort: 'bogus',
        page: '-3',
        size: '7',
      }),
    ).toEqual(ORDERS_URL_DEFAULTS);
  });

  it('round-trips a full state', () => {
    const state = {
      tab: 'unfulfilled' as const,
      search: 'maria',
      customerId: 'cus_12',
      channel: 'marketplace' as const,
      period: '30d' as const,
      sort: { field: 'total' as const, direction: 'asc' as const },
      page: 3,
      pageSize: 25,
    };
    const params = toOrdersQueryParams(state);
    expect(params).toEqual({
      q: 'maria',
      customer: 'cus_12',
      status: 'unfulfilled',
      channel: 'marketplace',
      period: '30d',
      sort: 'total',
      page: '3',
      size: '25',
    });
    expect(parseOrdersUrlState(params)).toEqual(state);
  });

  it('leaves the defaults out of the URL', () => {
    expect(toOrdersQueryParams(ORDERS_URL_DEFAULTS)).toEqual({});
  });
});
