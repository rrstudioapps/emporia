import { Observable } from 'rxjs';
import {
  AddStockManyInput,
  AdjustInput,
  InventoryBulkResult,
  InventoryHistory,
  InventoryItem,
  InventoryPage,
  InventoryQuery,
} from './inventory.models';

/**
 * Inventory contract: one row per variant. Filters, sorting and pagination are server-side.
 * Errors the UI expects: 403 (needs `inventory.adjust`), 404 (missing variant), 422 (invalid quantity
 * or stock that would end up negative).
 */
export abstract class InventoryApi {
  abstract list(query: InventoryQuery): Observable<InventoryPage>;
  /** All variants matching the filters (ignores pagination): used by the CSV export. */
  abstract export(query: Omit<InventoryQuery, 'page' | 'pageSize'>): Observable<InventoryItem[]>;
  /** Category names, for the filter. */
  abstract categories(): Observable<string[]>;
  /** Movement history of a variant: corrections, sales, refunds and cancellations with restock. */
  abstract history(sku: string): Observable<InventoryHistory>;
  /** Corrects a variant's stock (permission `inventory.adjust`). */
  abstract adjust(sku: string, input: AdjustInput): Observable<InventoryItem>;
  /** Adds the same quantity to several variants (permission `inventory.adjust`). */
  abstract addStockMany(input: AddStockManyInput): Observable<InventoryBulkResult>;
}
