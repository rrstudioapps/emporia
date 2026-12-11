import { Page, Sort } from '../../../core/models/page';
import { StockLevel } from '../../../core/mock/low-stock';
import { IncomingStock } from '../../../core/store/store.models';

export type { StockLevel };

/** List tabs: each one filters by the stock level of the variant. */
export type InventoryTab = 'all' | 'low' | 'out';

export const INVENTORY_TABS: readonly { value: InventoryTab; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'low', label: 'Low stock' },
  { value: 'out', label: 'Out of stock' },
];

export const STOCK_LEVEL_LABELS: Record<StockLevel, string> = {
  in_stock: 'In stock',
  low: 'Low',
  out: 'Out of stock',
};

export type InventorySortField = 'name' | 'available' | 'committed';

export interface InventoryQuery {
  tab: InventoryTab;
  /** Product name, variant title or SKU. */
  search: string;
  /** Category name or 'all'. */
  category: string;
  /** Id of the product whose variants alone are shown; empty = all. */
  product: string;
  sort: Sort<InventorySortField>;
  page: number;
  pageSize: number;
}

/** List row: a variant. */
export interface InventoryItem {
  /** Unique across the whole catalog. */
  sku: string;
  productId: string;
  productName: string;
  /** E.g. "M / Black"; "Default" if the product has no options. */
  variantTitle: string;
  category: string;
  /** Units in stock. */
  available: number;
  /** Units in paid orders not yet shipped. */
  committed: number;
  /** Incoming reorder, if any. */
  incoming: IncomingStock | null;
  level: StockLevel;
}

export interface InventoryPage extends Page<InventoryItem> {
  /** Count of each tab with the other filters applied (the tab itself excluded). */
  counts: Record<InventoryTab, number>;
  /** Threshold used for "Low" (notification preference, 5 if unset). */
  lowStockThreshold: number;
  /** The product of the `product` filter, if set and existing. */
  product: { id: string; name: string } | null;
}

export type AdjustMode = 'add' | 'remove' | 'set';

export const ADJUST_MODES: readonly { value: AdjustMode; label: string }[] = [
  { value: 'add', label: 'Add' },
  { value: 'remove', label: 'Remove' },
  { value: 'set', label: 'Set to' },
];

export type AdjustReason = 'received' | 'correction' | 'damaged' | 'returned' | 'other';

export const ADJUST_REASONS: readonly { value: AdjustReason; label: string }[] = [
  { value: 'received', label: 'Received' },
  { value: 'correction', label: 'Correction' },
  { value: 'damaged', label: 'Damaged' },
  { value: 'returned', label: 'Returned' },
  { value: 'other', label: 'Other' },
];

/** What is sent to correct a variant's stock. */
export interface AdjustInput {
  mode: AdjustMode;
  /** Integer: to add, to remove or the new stock (with `set`, 0 too). */
  quantity: number;
  reason: AdjustReason;
  /** Optional, at most `INVENTORY_LIMITS.noteMax` characters. */
  note: string;
}

/** Bulk addition to several variants: same quantity and same reason. */
export interface AddStockManyInput {
  skus: string[];
  quantity: number;
  reason: AdjustReason;
  note: string;
}

export interface InventoryBulkResult {
  /** SKUs corrected. */
  done: string[];
  /** Those that no longer existed. */
  skipped: { sku: string; reason: string }[];
}

export type MovementKind = 'sale' | 'refund' | 'cancellation' | 'adjustment';

export interface StockMovement {
  id: string;
  /** ISO. */
  at: string;
  /** Positive when units come in, negative when they go out. */
  delta: number;
  kind: MovementKind;
  /** Only `adjustment`. */
  reason?: AdjustReason;
  note?: string;
  /** Sales, refunds and cancellations. */
  orderId?: string;
  orderNumber?: number;
  /** Who performed the action; null for sales. */
  user: string | null;
}

export interface InventoryHistory {
  item: InventoryItem;
  /** Newest first, at most `INVENTORY_LIMITS.historyMax`. */
  movements: StockMovement[];
  /** How many movements exist in total. */
  total: number;
}

export const INVENTORY_LIMITS = {
  /** Maximum quantity in a correction. */
  quantityMax: 100_000,
  noteMax: 200,
  historyMax: 100,
} as const;

/** Stock after the correction, or null if the quantity is not a valid integer. */
export function adjustedStock(current: number, mode: AdjustMode, quantity: number): number | null {
  if (!Number.isInteger(quantity)) return null;
  return mode === 'add' ? current + quantity : mode === 'remove' ? current - quantity : quantity;
}
