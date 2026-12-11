import { Params } from '@angular/router';
import { Sort } from '../../core/models/page';
import { CUSTOMER_TABS, CustomerQuery, CustomerSegment, CustomerSortField } from './data-access/customers.models';

/** The list state that lives in the URL, so a filtered view can be saved and shared. */
export type CustomersUrlState = CustomerQuery;

export const CUSTOMERS_URL_DEFAULTS: CustomersUrlState = {
  tab: 'all',
  search: '',
  country: 'all',
  sort: { field: 'name', direction: 'asc' },
  page: 1,
  pageSize: 10,
};

const SORT_FIELDS: readonly CustomerSortField[] = ['name', 'orders', 'spent', 'lastOrder', 'since'];
const PAGE_SIZES = [10, 25, 50];

/** Reads the state from the query params; anything missing or invalid falls back to the default. */
export function parseCustomersUrlState(params: Params): CustomersUrlState {
  const d = CUSTOMERS_URL_DEFAULTS;
  const str = (key: string) => (typeof params[key] === 'string' ? (params[key] as string) : '');
  const int = (key: string) => Number.parseInt(str(key), 10);

  const tab = str('segment') as CustomerSegment;
  const rawSort = str('sort');
  const sortField = rawSort.replace(/^-/, '') as CustomerSortField;
  const page = int('page');
  const pageSize = int('size');

  return {
    tab: CUSTOMER_TABS.some((t) => t.value === tab) ? tab : d.tab,
    search: str('q').trim(),
    country: /^[A-Za-z]{2}$/.test(str('country')) ? str('country').toUpperCase() : d.country,
    sort: SORT_FIELDS.includes(sortField)
      ? { field: sortField, direction: rawSort.startsWith('-') ? 'desc' : 'asc' }
      : d.sort,
    page: page > 0 ? page : d.page,
    pageSize: PAGE_SIZES.includes(pageSize) ? pageSize : d.pageSize,
  };
}

/** Writes the state as query params, leaving out default values to keep the URL short. */
export function toCustomersQueryParams(state: CustomersUrlState): Params {
  const d = CUSTOMERS_URL_DEFAULTS;
  const sortParam = (s: Sort<CustomerSortField>) => (s.direction === 'desc' ? '-' : '') + s.field;
  const sort = sortParam(state.sort);
  const params: Params = {
    q: state.search.trim() || null,
    segment: state.tab !== d.tab ? state.tab : null,
    country: state.country !== d.country ? state.country : null,
    sort: sort !== sortParam(d.sort) ? sort : null,
    page: state.page !== d.page ? String(state.page) : null,
    size: state.pageSize !== d.pageSize ? String(state.pageSize) : null,
  };
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== null));
}
