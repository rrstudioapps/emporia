import { Page, Sort } from '../../../core/models/page';
import {
  OrderEvent,
  OrderStatus,
  PaymentStatus,
  SalesChannel,
} from '../../../core/store/store.models';

/** List tabs: each one is a filter on the order status. */
export type OrderTab = 'all' | 'unfulfilled' | 'unpaid' | 'fulfilled' | 'refunded' | 'cancelled';

export const ORDER_TABS: readonly { value: OrderTab; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'unfulfilled', label: 'Unfulfilled' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'fulfilled', label: 'Fulfilled' },
  { value: 'refunded', label: 'Refunded' },
  { value: 'cancelled', label: 'Cancelled' },
];

export type OrderPeriod = '7d' | '30d' | '90d' | '12m' | 'all';

export const ORDER_PERIODS: readonly { value: OrderPeriod; label: string; days: number | null }[] =
  [
    { value: '7d', label: 'Last 7 days', days: 7 },
    { value: '30d', label: 'Last 30 days', days: 30 },
    { value: '90d', label: 'Last 90 days', days: 90 },
    { value: '12m', label: 'Last 12 months', days: 365 },
    { value: 'all', label: 'All time', days: null },
  ];

export const CHANNEL_LABELS: Record<SalesChannel, string> = {
  online_store: 'Online store',
  marketplace: 'Marketplace',
  social: 'Social',
  pos: 'Point of sale',
};

export type OrderSortField = 'createdAt' | 'total';

export interface OrderQuery {
  tab: OrderTab;
  /** Order number ("1042" or "#1042"), customer name or email. */
  search: string;
  /** Customer id: shows only their orders ('' = all). */
  customerId: string;
  channel: SalesChannel | 'all';
  period: OrderPeriod;
  sort: Sort<OrderSortField>;
  page: number;
  pageSize: number;
}

/** List row. Amounts in euro cents. */
export interface OrderSummary {
  id: string;
  number: number;
  createdAt: string;
  customerName: string;
  customerEmail: string;
  channel: SalesChannel;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  /** Number of units (sum of the quantities). */
  itemCount: number;
  total: number;
  /** How much has already been refunded (even partially). */
  refunded: number;
}

export interface OrderPage extends Page<OrderSummary> {
  /** Count of each tab with the other filters applied (the tab itself excluded). */
  counts: Record<OrderTab, number>;
}

export interface OrderLine {
  productId: string;
  productName: string;
  /** E.g. "M / Black"; "Default" for products without options. */
  variantTitle: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface OrderCustomer {
  id: string;
  name: string;
  email: string;
  /** ISO 3166-1 alpha-2 code. */
  country: string;
  /** All the customer's orders. */
  ordersCount: number;
  /** Spent on their paid or fulfilled orders, net of refunds. */
  totalSpent: number;
}

export interface ShippingAddress {
  name: string;
  line1: string;
  line2?: string;
  postalCode: string;
  city: string;
  /** Province/state, where used. */
  region?: string;
  /** ISO 3166-1 alpha-2 code. */
  country: string;
  countryName: string;
}

export type { OrderEvent, OrderEventType } from '../../../core/store/store.models';

export interface OrderDetail extends OrderSummary {
  subtotal: number;
  discount: number;
  discountCode?: string;
  shipping: number;
  tax: number;
  /** total - refunded. */
  net: number;
  /** How much can still be refunded (0 if the order is not refundable). */
  refundable: number;
  lines: OrderLine[];
  customer: OrderCustomer;
  shippingAddress: ShippingAddress;
  /** Oldest to newest. */
  events: OrderEvent[];
}

export const CARRIERS: readonly string[] = [
  'DHL',
  'UPS',
  'FedEx',
  'DPD',
  'GLS',
  'BRT',
  'Royal Mail',
  'USPS',
];

export interface FulfillRequest {
  carrier: string;
  trackingNumber: string;
  notifyCustomer: boolean;
}

export interface RefundRequest {
  /** In cents: more than 0 and at most the refundable amount. */
  amount: number;
  reason: string;
  /** Puts the items back in stock. */
  restock: boolean;
}

export interface CancelRequest {
  reason: string;
  restock: boolean;
}

export interface FulfillManyResult {
  fulfilled: string[];
  /** Orders skipped because they were not paid or were already shipped/cancelled/refunded. */
  skipped: { id: string; reason: string }[];
}
