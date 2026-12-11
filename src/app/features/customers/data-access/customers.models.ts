import { Page, Sort } from '../../../core/models/page';
import { CustomerNote, OrderStatus, PaymentStatus } from '../../../core/store/store.models';

export type { CustomerNote } from '../../../core/store/store.models';

/**
 * List tabs. They are filters that can overlap: a customer on their second order from two
 * weeks ago is both New and Returning. The rules are in `CUSTOMER_RULES`.
 */
export type CustomerSegment = 'all' | 'new' | 'returning' | 'vip' | 'at_risk' | 'subscribed';

export const CUSTOMER_TABS: readonly { value: CustomerSegment; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'new', label: 'New' },
  { value: 'returning', label: 'Returning' },
  { value: 'vip', label: 'VIP' },
  { value: 'at_risk', label: 'At risk' },
  { value: 'subscribed', label: 'Subscribed' },
];

/** Segment thresholds (applied by the server; also used here to explain them in the interface). */
export const CUSTOMER_RULES = {
  /** New: the first order is less than this many days old. */
  newDays: 30,
  /** Returning: at least this many orders. */
  returningOrders: 2,
  /** VIP: the top 5% by spend (among those who spent anything). */
  vipShare: 0.05,
  /** At risk: no order for at least this many days, but at least 2 in the past. */
  atRiskDays: 180,
  atRiskMinOrders: 2,
} as const;

/** Segments of a customer (all except "all"). */
export type CustomerSegmentTag = Exclude<CustomerSegment, 'all'>;

export type CustomerSortField = 'name' | 'orders' | 'spent' | 'lastOrder' | 'since';

export interface CustomerQuery {
  tab: CustomerSegment;
  /** Name or email. */
  search: string;
  /** ISO country code, or 'all'. */
  country: string;
  sort: Sort<CustomerSortField>;
  page: number;
  pageSize: number;
}

/** List row. Amounts in euro cents, net of refunds. */
export interface CustomerSummary {
  id: string;
  name: string;
  email: string;
  country: string;
  createdAt: string;
  marketingOptIn: boolean;
  tags: string[];
  segments: CustomerSegmentTag[];
  /** All their orders. */
  orders: number;
  /** Spent on their paid or fulfilled orders, minus refunds. */
  totalSpent: number;
  lastOrderAt: string | null;
}

export interface CustomerPage extends Page<CustomerSummary> {
  /** Count per tab, with search and country applied. */
  counts: Record<CustomerSegment, number>;
  /** Minimum spend to be VIP right now (0 if there is no spend yet). */
  vipThreshold: number;
}

export interface CustomerOrder {
  id: string;
  number: number;
  createdAt: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  total: number;
  refunded: number;
}

export interface CustomerAddress {
  name: string;
  line1: string;
  line2?: string;
  postalCode: string;
  city: string;
  region?: string;
  country: string;
  countryName: string;
}

export interface CustomerStats {
  orders: number;
  totalSpent: number;
  /** totalSpent divided by the orders that count (paid or fulfilled); 0 if there are none. */
  averageOrder: number;
  lastOrderAt: string | null;
}

export interface CustomerDetail {
  id: string;
  name: string;
  email: string;
  country: string;
  createdAt: string;
  marketingOptIn: boolean;
  tags: string[];
  segments: CustomerSegmentTag[];
  stats: CustomerStats;
  /** Newest first. */
  orders: CustomerOrder[];
  /** Address of the last order; null if they have not ordered yet. */
  address: CustomerAddress | null;
  /** Newest first. */
  notes: CustomerNote[];
}

/** Editable personal data. */
export interface CustomerInput {
  name: string;
  email: string;
  country: string;
}

export interface AddTagManyInput {
  ids: string[];
  tag: string;
}

export interface CustomerBulkResult {
  done: string[];
  skipped: { id: string; reason: string }[];
}

export const CUSTOMER_LIMITS = {
  nameMax: 80,
  emailMax: 120,
  noteMax: 500,
  tagMax: 24,
  tagsPerCustomer: 10,
} as const;

/** Tag: lowercase letters, numbers and hyphens (e.g. "wholesale", "back-in-stock"). */
export const TAG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const SUGGESTED_TAGS: readonly string[] = ['wholesale', 'vip', 'press', 'influencer', 'support'];
