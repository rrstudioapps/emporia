import { storage } from '../storage/local-storage';
import { LOW_STOCK_THRESHOLD } from '../store/store.models';

/** "Low stock" threshold: the one from the notification preferences if set (5 otherwise). Used by Products and Inventory.  */
export function lowStockThreshold(): number {
  const prefs = storage.get<{ lowStockThreshold?: unknown } | null>('mock.notifications', null);
  const value = prefs?.lowStockThreshold;
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : LOW_STOCK_THRESHOLD;
}

/** Level of a variant: out of stock at zero, "low" at the threshold or below.  */
export type StockLevel = 'in_stock' | 'low' | 'out';

export function stockLevel(quantity: number, threshold: number): StockLevel {
  return quantity <= 0 ? 'out' : quantity <= threshold ? 'low' : 'in_stock';
}
