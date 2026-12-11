import { Observable } from 'rxjs';
import {
  DiscountBulkAction,
  DiscountBulkResult,
  DiscountDetail,
  DiscountInput,
  DiscountPage,
  DiscountProductOption,
  DiscountQuery,
} from './discounts.models';

/**
 * Discount codes contract. Filters, sorting and pagination are server-side; uses, revenue and discount
 * granted are derived from the orders using the code. The status (active, scheduled, expired, disabled)
 * is derived from the dates and the "disabled" flag. Errors the UI expects: 403 (needs `discounts.manage`),
 * 404 (missing code), 409 (code already in use), 422 (invalid field).
 */
export abstract class DiscountsApi {
  abstract list(query: DiscountQuery): Observable<DiscountPage>;
  abstract get(code: string): Observable<DiscountDetail>;
  abstract create(input: DiscountInput): Observable<DiscountDetail>;
  /** The code cannot be changed: `input.code` must be the one in the URL. */
  abstract update(code: string, input: DiscountInput): Observable<DiscountDetail>;
  abstract setDisabled(code: string, disabled: boolean): Observable<DiscountDetail>;
  abstract delete(code: string): Observable<void>;
  /** Disable, Enable or Delete on several codes; those that cannot be touched end up in `skipped`. */
  abstract bulk(action: DiscountBulkAction, codes: string[]): Observable<DiscountBulkResult>;
  /** Catalog categories to choose from. */
  abstract categories(): Observable<string[]>;
  /** Products to choose by name or SKU (the first 8). */
  abstract searchProducts(search: string): Observable<DiscountProductOption[]>;
}
