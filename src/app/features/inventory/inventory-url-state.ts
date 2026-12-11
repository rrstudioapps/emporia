import { Params } from '@angular/router';
import { Sort } from '../../core/models/page';
import { INVENTORY_TABS, InventoryQuery, InventorySortField, InventoryTab } from './data-access/inventory.models';

/** The list state that lives in the URL, so a filtered view can be saved and shared. */
export type InventoryUrlState = InventoryQuery;

export const INVENTORY_URL_DEFAULTS: InventoryUrlState = {
  tab: 'all',
  search: '',
  category: 'all',
  product: '',
  sort: { field: 'name', direction: 'asc' },
  page: 1,
  pageSize: 10,
};

const SORT_FIELDS: readonly InventorySortField[] = ['name', 'available', 'committed'];
const PAGE_SIZES = [10, 25, 50];

/** Reads the state from the query params; anything missing or invalid falls back to the default. */
export function parseInventoryUrlState(params: Params): InventoryUrlState {
  const d = INVENTORY_URL_DEFAULTS;
  const str = (key: string) => (typeof params[key] === 'string' ? (params[key] as string) : '');
  const int = (key: string) => Number.parseInt(str(key), 10);

  const tab = str('level') as InventoryTab;
  const rawSort = str('sort');
  const sortField = rawSort.replace(/^-/, '') as InventorySortField;
  const page = int('page');
  const pageSize = int('size');

  return {
    tab: INVENTORY_TABS.some((t) => t.value === tab) ? tab : d.tab,
    search: str('q').trim(),
    category: str('category').trim() || d.category,
    product: str('product').trim(),
    sort: SORT_FIELDS.includes(sortField)
      ? { field: sortField, direction: rawSort.startsWith('-') ? 'desc' : 'asc' }
      : d.sort,
    page: page > 0 ? page : d.page,
    pageSize: PAGE_SIZES.includes(pageSize) ? pageSize : d.pageSize,
  };
}

/** Writes the state as query params, leaving out default values to keep the URL short. */
export function toInventoryQueryParams(state: InventoryUrlState): Params {
  const d = INVENTORY_URL_DEFAULTS;
  const sortParam = (s: Sort<InventorySortField>) => (s.direction === 'desc' ? '-' : '') + s.field;
  const sort = sortParam(state.sort);
  const params: Params = {
    q: state.search.trim() || null,
    level: state.tab !== d.tab ? state.tab : null,
    category: state.category !== d.category ? state.category : null,
    product: state.product || null,
    sort: sort !== sortParam(d.sort) ? sort : null,
    page: state.page !== d.page ? String(state.page) : null,
    size: state.pageSize !== d.pageSize ? String(state.pageSize) : null,
  };
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== null));
}
