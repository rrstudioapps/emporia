import { Params } from '@angular/router';
import { Sort } from '../../core/models/page';
import { DISCOUNT_TABS, DiscountQuery, DiscountSortField, DiscountTab } from './data-access/discounts.models';

/** The list state that lives in the URL, so a filtered view can be saved and shared. */
export type DiscountsUrlState = DiscountQuery;

export const DISCOUNTS_URL_DEFAULTS: DiscountsUrlState = {
  tab: 'all',
  search: '',
  sort: { field: 'code', direction: 'asc' },
  page: 1,
  pageSize: 25,
};

const SORT_FIELDS: readonly DiscountSortField[] = ['code', 'usage', 'ends'];
const PAGE_SIZES = [10, 25, 50];

/** Reads the state from the query params; anything missing or invalid falls back to the default. */
export function parseDiscountsUrlState(params: Params): DiscountsUrlState {
  const d = DISCOUNTS_URL_DEFAULTS;
  const str = (key: string) => (typeof params[key] === 'string' ? (params[key] as string) : '');
  const int = (key: string) => Number.parseInt(str(key), 10);

  const tab = str('status') as DiscountTab;
  const rawSort = str('sort');
  const sortField = rawSort.replace(/^-/, '') as DiscountSortField;
  const page = int('page');
  const pageSize = int('size');

  return {
    tab: DISCOUNT_TABS.some((t) => t.value === tab) ? tab : d.tab,
    search: str('q').trim(),
    sort: SORT_FIELDS.includes(sortField)
      ? { field: sortField, direction: rawSort.startsWith('-') ? 'desc' : 'asc' }
      : d.sort,
    page: page > 0 ? page : d.page,
    pageSize: PAGE_SIZES.includes(pageSize) ? pageSize : d.pageSize,
  };
}

/** Writes the state as query params, leaving out default values to keep the URL short. */
export function toDiscountsQueryParams(state: DiscountsUrlState): Params {
  const d = DISCOUNTS_URL_DEFAULTS;
  const sortParam = (s: Sort<DiscountSortField>) => (s.direction === 'desc' ? '-' : '') + s.field;
  const sort = sortParam(state.sort);
  const params: Params = {
    q: state.search.trim() || null,
    status: state.tab !== d.tab ? state.tab : null,
    sort: sort !== sortParam(d.sort) ? sort : null,
    page: state.page !== d.page ? String(state.page) : null,
    size: state.pageSize !== d.pageSize ? String(state.pageSize) : null,
  };
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== null));
}
