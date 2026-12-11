import { Params } from '@angular/router';
import { Sort } from '../../core/models/page';
import { SalesChannel } from '../../core/store/store.models';
import {
  CHANNEL_LABELS,
  ORDER_PERIODS,
  ORDER_TABS,
  OrderPeriod,
  OrderQuery,
  OrderSortField,
  OrderTab,
} from './data-access/orders.models';

/** The list state that lives in the URL, so a filtered view can be saved and shared. */
export type OrdersUrlState = OrderQuery;

export const ORDERS_URL_DEFAULTS: OrdersUrlState = {
  tab: 'all',
  search: '',
  customerId: '',
  channel: 'all',
  period: 'all',
  sort: { field: 'createdAt', direction: 'desc' },
  page: 1,
  pageSize: 10,
};

const SORT_FIELDS: readonly OrderSortField[] = ['createdAt', 'total'];
const PAGE_SIZES = [10, 25, 50];

/** Reads the state from the query params; anything missing or invalid falls back to the default. */
export function parseOrdersUrlState(params: Params): OrdersUrlState {
  const d = ORDERS_URL_DEFAULTS;
  const str = (key: string) => (typeof params[key] === 'string' ? (params[key] as string) : '');
  const int = (key: string) => Number.parseInt(str(key), 10);

  const tab = str('status') as OrderTab;
  const channel = str('channel') as SalesChannel;
  const period = str('period') as OrderPeriod;
  const rawSort = str('sort');
  const sortField = rawSort.replace(/^-/, '') as OrderSortField;
  const page = int('page');
  const pageSize = int('size');

  return {
    tab: ORDER_TABS.some((t) => t.value === tab) ? tab : d.tab,
    search: str('q').trim(),
    customerId: str('customer').trim(),
    channel: channel in CHANNEL_LABELS ? channel : d.channel,
    period: ORDER_PERIODS.some((p) => p.value === period) ? period : d.period,
    sort: SORT_FIELDS.includes(sortField)
      ? { field: sortField, direction: rawSort.startsWith('-') ? 'desc' : 'asc' }
      : d.sort,
    page: page > 0 ? page : d.page,
    pageSize: PAGE_SIZES.includes(pageSize) ? pageSize : d.pageSize,
  };
}

/** Writes the state as query params, leaving out default values to keep the URL short. */
export function toOrdersQueryParams(state: OrdersUrlState): Params {
  const d = ORDERS_URL_DEFAULTS;
  const sortParam = (s: Sort<OrderSortField>) => (s.direction === 'desc' ? '-' : '') + s.field;
  const sort = sortParam(state.sort);
  const params: Params = {
    q: state.search.trim() || null,
    customer: state.customerId.trim() || null,
    status: state.tab !== d.tab ? state.tab : null,
    channel: state.channel !== d.channel ? state.channel : null,
    period: state.period !== d.period ? state.period : null,
    sort: sort !== sortParam(d.sort) ? sort : null,
    page: state.page !== d.page ? String(state.page) : null,
    size: state.pageSize !== d.pageSize ? String(state.pageSize) : null,
  };
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== null));
}
