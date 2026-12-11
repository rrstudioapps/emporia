import { Params } from '@angular/router';
import { Sort } from '../../core/models/page';
import {
  PRODUCT_TABS,
  ProductQuery,
  ProductSortField,
  ProductTab,
  STOCK_FILTERS,
  StockFilter,
} from './data-access/products.models';

/** The list state that lives in the URL, so a filtered view can be saved and shared. */
export type ProductsUrlState = ProductQuery;

export const PRODUCTS_URL_DEFAULTS: ProductsUrlState = {
  tab: 'all',
  search: '',
  category: 'all',
  stock: 'all',
  sort: { field: 'name', direction: 'asc' },
  page: 1,
  pageSize: 10,
};

const SORT_FIELDS: readonly ProductSortField[] = ['name', 'price', 'stock', 'sold'];
const PAGE_SIZES = [10, 25, 50];

/** Reads the state from the query params; anything missing or invalid falls back to the default. */
export function parseProductsUrlState(params: Params): ProductsUrlState {
  const d = PRODUCTS_URL_DEFAULTS;
  const str = (key: string) => (typeof params[key] === 'string' ? (params[key] as string) : '');
  const int = (key: string) => Number.parseInt(str(key), 10);

  const tab = str('status') as ProductTab;
  const stock = str('stock') as StockFilter;
  const rawSort = str('sort');
  const sortField = rawSort.replace(/^-/, '') as ProductSortField;
  const page = int('page');
  const pageSize = int('size');

  return {
    tab: PRODUCT_TABS.some((t) => t.value === tab) ? tab : d.tab,
    search: str('q').trim(),
    category: str('category').trim() || d.category,
    stock: STOCK_FILTERS.some((s) => s.value === stock) ? stock : d.stock,
    sort: SORT_FIELDS.includes(sortField)
      ? { field: sortField, direction: rawSort.startsWith('-') ? 'desc' : 'asc' }
      : d.sort,
    page: page > 0 ? page : d.page,
    pageSize: PAGE_SIZES.includes(pageSize) ? pageSize : d.pageSize,
  };
}

/** Writes the state as query params, leaving out default values to keep the URL short. */
export function toProductsQueryParams(state: ProductsUrlState): Params {
  const d = PRODUCTS_URL_DEFAULTS;
  const sortParam = (s: Sort<ProductSortField>) => (s.direction === 'desc' ? '-' : '') + s.field;
  const sort = sortParam(state.sort);
  const params: Params = {
    q: state.search.trim() || null,
    status: state.tab !== d.tab ? state.tab : null,
    category: state.category !== d.category ? state.category : null,
    stock: state.stock !== d.stock ? state.stock : null,
    sort: sort !== sortParam(d.sort) ? sort : null,
    page: state.page !== d.page ? String(state.page) : null,
    size: state.pageSize !== d.pageSize ? String(state.pageSize) : null,
  };
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== null));
}
