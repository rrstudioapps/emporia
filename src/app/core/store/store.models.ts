/**
 * Data model of the store (Emporia). The e-commerce features (orders, products, stock,
 * customers, discounts) work on these types; with a real backend they would be the API responses.
 * All amounts are in euro cents (integers): they are only formatted for display.
 */

/** The template's single currency. */
export const STORE_CURRENCY = 'EUR';

/** At or below this stock a variant counts as "low stock". */
export const LOW_STOCK_THRESHOLD = 5;

export type ProductStatus = 'active' | 'draft' | 'archived';

export interface ProductVariant {
  /** Unique across the whole catalog. */
  sku: string;
  /** E.g. "M / Black"; "Default" for products without options. */
  title: string;
  /** Value chosen for each product option (e.g. `{ size: 'M', color: 'Black' }`); empty without options. */
  options: Record<string, string>;
  /** Price of this variant in cents, if different from the product's. */
  price?: number;
  /** Current stock: initial stock minus what the orders have already committed. */
  stock: number;
  /** Stock at the start of the history (before all generated orders). */
  initialStock: number;
  /** Reorder already placed with the supplier and not yet arrived (only on some variants). */
  incoming?: IncomingStock;
}

export interface IncomingStock {
  quantity: number;
  /** Expected arrival date (ISO). */
  expectedAt: string;
}

export interface Product {
  id: string;
  name: string;
  /** Free text of the product page; absent from the generated data. */
  description?: string;
  sku: string;
  category: string;
  /** Selling price, in cents, tax excluded. */
  price: number;
  /** Struck-through list price, if the product is on sale. */
  compareAtPrice?: number;
  /** Purchase cost, in cents. */
  cost: number;
  status: ProductStatus;
  variants: ProductVariant[];
  createdAt: string;
}

export interface Customer {
  id: string;
  name: string;
  /** Always on a `.test` domain: fake data, no real person. */
  email: string;
  /** ISO 3166-1 alpha-2 code. */
  country: string;
  createdAt: string;
  marketingOptIn: boolean;
  /** Internal labels (e.g. "wholesale"); absent from the generated data, added by the user. */
  tags?: string[];
}

/** Internal note on a customer: only the team sees it, never the customer. */
export interface CustomerNote {
  id: string;
  text: string;
  /** Name of who wrote it. */
  author: string | null;
  createdAt: string;
}

export type OrderStatus = 'pending' | 'paid' | 'fulfilled' | 'refunded' | 'cancelled';
export type PaymentStatus = 'pending' | 'paid' | 'refunded' | 'voided';
export type SalesChannel = 'online_store' | 'marketplace' | 'social' | 'pos';

export interface OrderItem {
  productId: string;
  variantSku: string;
  quantity: number;
  /** Unit price at the time of the order, in cents. */
  unitPrice: number;
}

export interface Order {
  id: string;
  /** Number visible to the customer, from 1001 up (shown as "#1001"). */
  number: number;
  customerId: string;
  createdAt: string;
  items: OrderItem[];
  /** Sum of quantity x unit price. */
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  /** subtotal - discount + shipping + tax. */
  total: number;
  /** Discount code applied, if any. */
  discountCode?: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  channel: SalesChannel;
  shippingCountry: string;
  /**
   * How much was refunded, in cents. Absent from the generated data (a `refunded` order
   * has been refunded in full, the others not at all); set by the store state (`core/mock/store-state.ts`)
   * after a partial refund. Use `refundedOf` to read it.
   */
  refunded?: number;
}

export type OrderEventType = 'created' | 'paid' | 'fulfilled' | 'refunded' | 'cancelled' | 'note';

export interface OrderEvent {
  id: string;
  type: OrderEventType;
  at: string;
  /** Ready-made text to display, e.g. "Shipped with DHL". */
  message: string;
  /** Only `fulfilled`. */
  carrier?: string;
  trackingNumber?: string;
  notifiedCustomer?: boolean;
  /** Only `refunded`, in cents. */
  amount?: number;
  /** `refunded` and `cancelled`. */
  reason?: string;
  restocked?: boolean;
}

export type DiscountType = 'percent' | 'fixed' | 'free_shipping';
export type DiscountStatus = 'active' | 'scheduled' | 'expired' | 'disabled';

export interface Discount {
  /** The code is also the identifier. */
  code: string;
  type: DiscountType;
  /** Percentage (1-100) for `percent`, cents for `fixed`, 0 for `free_shipping`. */
  value: number;
  /** How many times it appears in the orders (derived). */
  usageCount: number;
  /** null = no limit. */
  usageLimit: number | null;
  startsAt: string;
  /** null = never expires. */
  endsAt: string | null;
  /** Turned off manually: wins over the dates (a disabled code is never "active"). Absent = on. */
  disabled?: boolean;
  /** What it applies to; absent = the whole store. */
  appliesTo?: DiscountScope;
  /** Minimum cart amount (before the discount), in cents. Alternative to `minQuantity`. */
  minSubtotal?: number;
  /** Minimum number of items in the cart. Alternative to `minSubtotal`. */
  minQuantity?: number;
  /** One use per customer. */
  oncePerCustomer?: boolean;
  /**
   * Status at generation time. Whoever displays it derives it from the dates and `disabled`
   * (`discountStatus`), because it changes over time.
   */
  status: DiscountStatus;
}

export interface DiscountScope {
  kind: 'all' | 'categories' | 'products';
  /** Only `categories`. */
  categories?: string[];
  /** Only `products`: product ids. */
  productIds?: string[];
}

/** Status of a code at a given date: manually disabled, scheduled, expired or active. */
export function discountStatus(
  d: { disabled?: boolean; startsAt: string; endsAt: string | null },
  now: number = Date.now(),
): DiscountStatus {
  if (d.disabled) return 'disabled';
  if (Date.parse(d.startsAt) > now) return 'scheduled';
  if (d.endsAt !== null && Date.parse(d.endsAt) < now) return 'expired';
  return 'active';
}

export interface StoreData {
  /** Reference instant ("now") used to generate the data. */
  generatedAt: string;
  products: Product[];
  customers: Customer[];
  orders: Order[];
  discounts: Discount[];
}
