import { Page, Sort } from '../../../core/models/page';
import { DiscountStatus, DiscountType, OrderStatus, PaymentStatus } from '../../../core/store/store.models';
import { formatPrice } from '../../../shared/utils/money';

export type { DiscountStatus, DiscountType } from '../../../core/store/store.models';

/** List tabs: the status is derived from the dates and the "manually disabled" flag. */
export type DiscountTab = 'all' | DiscountStatus;

export const DISCOUNT_TABS: readonly { value: DiscountTab; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'expired', label: 'Expired' },
  { value: 'disabled', label: 'Disabled' },
];

export const DISCOUNT_TYPE_LABELS: Record<DiscountType, string> = {
  percent: 'Percentage',
  fixed: 'Fixed amount',
  free_shipping: 'Free shipping',
};

export type DiscountSortField = 'code' | 'usage' | 'ends';

export interface DiscountQuery {
  tab: DiscountTab;
  /** Searches in the code. */
  search: string;
  sort: Sort<DiscountSortField>;
  page: number;
  pageSize: number;
}

export type DiscountScopeKind = 'all' | 'categories' | 'products';

/** What a code applies to, with the product names already resolved. */
export interface DiscountScopeView {
  kind: DiscountScopeKind;
  categories: string[];
  products: { id: string; name: string }[];
}

/** List row. Amounts in euro cents. */
export interface DiscountSummary {
  code: string;
  type: DiscountType;
  /** Percentage (1-100) for `percent`, cents for `fixed`, 0 for `free_shipping`. */
  value: number;
  status: DiscountStatus;
  disabled: boolean;
  appliesTo: DiscountScopeView;
  /** Minimum cart amount, in cents; null = none. */
  minSubtotal: number | null;
  /** Minimum number of items; null = none. */
  minQuantity: number | null;
  usageCount: number;
  /** null = no limit. */
  usageLimit: number | null;
  oncePerCustomer: boolean;
  startsAt: string;
  endsAt: string | null;
  /** Collected from paid or fulfilled orders with this code, net of refunds. */
  revenue: number;
  /** Discount granted in the same orders (0 for free shipping: it is not a price discount). */
  discountTotal: number;
}

export interface DiscountPage extends Page<DiscountSummary> {
  /** Count per tab, with the search applied. */
  counts: Record<DiscountTab, number>;
}

export interface DiscountOrder {
  id: string;
  number: number;
  createdAt: string;
  customerName: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  total: number;
  refunded: number;
  discount: number;
}

export interface DiscountDetail extends DiscountSummary {
  /** Orders that used the code (any status). */
  orders: number;
  /** Latest orders, newest first. */
  recentOrders: DiscountOrder[];
}

/** What is sent to create or edit a code. */
export interface DiscountInput {
  /** Uppercase, A-Z, 0-9 and hyphen. Cannot be changed after creation. */
  code: string;
  type: DiscountType;
  /** Percentage for `percent`, cents for `fixed`, 0 for `free_shipping`. */
  value: number;
  scope: DiscountScopeKind;
  /** Only with `scope: 'categories'`. */
  categories: string[];
  /** Only with `scope: 'products'`. */
  productIds: string[];
  /** At most one of `minSubtotal` and `minQuantity`. */
  minSubtotal: number | null;
  minQuantity: number | null;
  usageLimit: number | null;
  oncePerCustomer: boolean;
  /** ISO. */
  startsAt: string;
  /** ISO, after `startsAt`; null = never expires. */
  endsAt: string | null;
}

export type DiscountBulkAction = 'enable' | 'disable' | 'delete';

export interface DiscountBulkResult {
  done: string[];
  skipped: { code: string; reason: string }[];
}

export interface DiscountProductOption {
  id: string;
  name: string;
  sku: string;
  category: string;
}

export const DISCOUNT_LIMITS = {
  codeMin: 3,
  codeMax: 24,
  /** Maximum for a fixed amount, in cents. */
  fixedMax: 100_000,
  quantityMax: 1000,
  usageLimitMax: 1_000_000,
  minSubtotalMax: 10_000_000,
  products: 25,
} as const;

/** Code: uppercase letters, numbers and hyphens, with no leading, trailing or doubled hyphens. */
export const CODE_PATTERN = /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/;

/** Data needed to describe a code in words (both the form and the list have it). */
export interface DiscountDescription {
  type: DiscountType;
  /** null while the person filling in the form has not yet entered a valid value. */
  value: number | null;
  scope: DiscountScopeKind;
  categories: string[];
  /** How many products, with `scope: 'products'`; if there is only one product the name can be passed. */
  productNames: string[];
  minSubtotal: number | null;
  minQuantity: number | null;
  usageLimit: number | null;
  oncePerCustomer: boolean;
  startsAt: string | null;
  endsAt: string | null;
}

/** "15% off", "€10 off" o "Free shipping". */
export function discountValueLabel(type: DiscountType, value: number | null): string {
  switch (type) {
    case 'percent':
      return `${value ?? '–'}% off`;
    case 'fixed':
      return value === null ? '€– off' : `${formatPrice(value)} off`;
    case 'free_shipping':
      return 'Free shipping';
  }
}

const month = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const monthYear = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** "Nov 20 – Dec 1", "From Nov 20", "Until Dec 1"; empty if there are no dates. The year appears only if it is not the current one. */
export function discountPeriod(startsAt: string | null, endsAt: string | null, now: number = Date.now()): string {
  const year = new Date(now).getUTCFullYear();
  const fmt = (iso: string) => {
    const d = new Date(iso);
    return (d.getUTCFullYear() === year ? month : monthYear).format(d);
  };
  if (startsAt && endsAt) return `${fmt(startsAt)} – ${fmt(endsAt)}`;
  if (startsAt) return `From ${fmt(startsAt)}`;
  if (endsAt) return `Until ${fmt(endsAt)}`;
  return '';
}

/** What the discount covers: "Apparel", "Apparel and Footwear", "3 products", "the whole store". */
export function discountScopeLabel(d: Pick<DiscountDescription, 'scope' | 'categories' | 'productNames'>): string {
  if (d.scope === 'categories' && d.categories.length) {
    return d.categories.length <= 2
      ? d.categories.join(' and ')
      : `${d.categories.length} categories`;
  }
  if (d.scope === 'products' && d.productNames.length) {
    return d.productNames.length === 1 ? d.productNames[0] : `${d.productNames.length} products`;
  }
  return 'the whole store';
}

/** "min. €50" o "min. 3 items"; empty string if there is no minimum. */
export function discountMinimumLabel(minSubtotal: number | null, minQuantity: number | null): string {
  if (minSubtotal) return `min. ${formatPrice(minSubtotal)}`;
  if (minQuantity) return `min. ${minQuantity} ${minQuantity === 1 ? 'item' : 'items'}`;
  return '';
}

/** Readable summary: "15% off Apparel · min. €50 · 100 uses · Nov 20 – Dec 1". */
export function describeDiscount(d: DiscountDescription, now: number = Date.now()): string {
  // Without a value the summary ("–% off ...") would say nothing: it prompts to fill it in.
  if (d.type !== 'free_shipping' && d.value === null) {
    return `Enter ${d.type === 'percent' ? 'a percentage' : 'an amount'} to preview the discount`;
  }
  const parts: string[] = [];
  parts.push(
    d.type === 'free_shipping'
      ? 'Free shipping'
      : `${discountValueLabel(d.type, d.value)} ${discountScopeLabel(d)}`,
  );
  const min = discountMinimumLabel(d.minSubtotal, d.minQuantity);
  if (min) parts.push(min);
  if (d.usageLimit) parts.push(`${d.usageLimit.toLocaleString('en-US')} uses`);
  if (d.oncePerCustomer) parts.push('once per customer');
  const period = discountPeriod(d.startsAt, d.endsAt, now);
  if (period) parts.push(period);
  return parts.join(' · ');
}

/** Short conditions for the list: minimum, what it applies to, one use per customer. Empty = none. */
export function discountConditions(d: Pick<DiscountSummary, 'type' | 'appliesTo' | 'minSubtotal' | 'minQuantity' | 'oncePerCustomer'>): string[] {
  const out: string[] = [];
  const min = discountMinimumLabel(d.minSubtotal, d.minQuantity);
  if (min) out.push(min);
  if (d.type !== 'free_shipping' && d.appliesTo.kind !== 'all') {
    out.push(
      discountScopeLabel({
        scope: d.appliesTo.kind,
        categories: d.appliesTo.categories,
        productNames: d.appliesTo.products.map((p) => p.name),
      }),
    );
  }
  if (d.oncePerCustomer) out.push('Once per customer');
  return out;
}
