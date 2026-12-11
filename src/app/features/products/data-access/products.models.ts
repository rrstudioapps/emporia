import { Page, Sort } from '../../../core/models/page';
import { OrderStatus, PaymentStatus, ProductStatus } from '../../../core/store/store.models';

/** List tabs: each one filters by product status. */
export type ProductTab = 'all' | ProductStatus;

export const PRODUCT_TABS: readonly { value: ProductTab; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'draft', label: 'Draft' },
  { value: 'archived', label: 'Archived' },
];

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  active: 'Active',
  draft: 'Draft',
  archived: 'Archived',
};

/**
 * Stock filter. A product is out of stock if it has no units in any variant, "low stock"
 * if at least one variant is at or below the threshold, otherwise available.
 */
export type StockFilter = 'all' | 'in_stock' | 'low' | 'out';

export const STOCK_FILTERS: readonly { value: StockFilter; label: string }[] = [
  { value: 'all', label: 'Any stock level' },
  { value: 'in_stock', label: 'In stock' },
  { value: 'low', label: 'Low stock' },
  { value: 'out', label: 'Out of stock' },
];

export type ProductSortField = 'name' | 'price' | 'stock' | 'sold';

export interface ProductQuery {
  tab: ProductTab;
  /** Product name or SKU, including one of its variants. */
  search: string;
  /** Category name or 'all'. */
  category: string;
  stock: StockFilter;
  sort: Sort<ProductSortField>;
  page: number;
  pageSize: number;
}

/** List row. Amounts in euro cents. */
export interface ProductSummary {
  id: string;
  name: string;
  sku: string;
  category: string;
  status: ProductStatus;
  /** Lowest price among product and variants. */
  priceMin: number;
  /** Highest price (equal to the minimum if all variants cost the same). */
  priceMax: number;
  compareAtPrice?: number;
  /** Units in stock, sum of the variants. */
  stock: number;
  variantCount: number;
  /** Variants at or below the threshold, but not out of stock (out-of-stock products have `stock` 0). */
  lowVariants: number;
  /** Variants with zero units. */
  outVariants: number;
  /** Units sold (paid or fulfilled orders). */
  sold: number;
}

export interface ProductPage extends Page<ProductSummary> {
  /** Count of each tab with the other filters applied (the tab itself excluded). */
  counts: Record<ProductTab, number>;
  /** Threshold used for "low stock" (notification preference, 5 if unset). */
  lowStockThreshold: number;
}

export interface ProductOption {
  /** E.g. "Size". */
  name: string;
  /** E.g. ["S", "M", "L"], in order. */
  values: string[];
}

export interface ProductVariantInput {
  sku: string;
  /** One value for each product option, keyed by option name. */
  options: Record<string, string>;
  /** In cents; null = same as the product. */
  price: number | null;
  stock: number;
}

export interface ProductVariantDetail extends ProductVariantInput {
  /** E.g. "M / Black"; "Default" for products without options. */
  title: string;
}

/** What is sent to create or edit a product. Amounts in cents. */
export interface ProductInput {
  name: string;
  description: string;
  category: string;
  status: ProductStatus;
  price: number;
  /** Struck-through price: if present, it must be greater than the price. */
  compareAtPrice: number | null;
  cost: number;
  /** Base SKU of the product. */
  sku: string;
  /** Up to 2 options; empty = no variant to choose. */
  options: ProductOption[];
  /**
   * The combinations sold (one per combination of values). Without options there is exactly one
   * variant, with empty options.
   */
  variants: ProductVariantInput[];
}

export interface ProductRecentOrder {
  id: string;
  number: number;
  createdAt: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  /** Units of this product in the order. */
  quantity: number;
}

export interface ProductStats {
  /** Units sold (paid or fulfilled orders). */
  unitsSold: number;
  /** Product revenue, in cents, before order discounts. */
  revenue: number;
  /** Orders that contain it, whatever the status. */
  ordersCount: number;
  /** The latest orders, newest first. */
  recentOrders: ProductRecentOrder[];
}

export interface ProductDetail extends ProductInput {
  id: string;
  variants: ProductVariantDetail[];
  createdAt: string;
  stats: ProductStats;
}

export interface ProductBulkResult {
  /** Ids of the edited or deleted products. */
  done: string[];
  /** Those that no longer existed. */
  skipped: { id: string; reason: string }[];
}

/** Shape rules shared by the form and the mock (which applies them like a real server). */
export const PRODUCT_LIMITS = {
  nameMax: 120,
  descriptionMax: 2000,
  skuMax: 40,
  optionNameMax: 30,
  optionValueMax: 30,
  valuesPerOption: 20,
  options: 2,
  variants: 100,
} as const;

/** Test for a SKU: letters, numbers, dot, hyphen and underscore. */
export const SKU_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/** Title of a variant: the values in option order, "Default" if there are none. */
export function variantTitle(options: ProductOption[], values: Record<string, string>): string {
  const parts = options.map((o) => values[o.name]).filter((v): v is string => !!v);
  return parts.length ? parts.join(' / ') : 'Default';
}
