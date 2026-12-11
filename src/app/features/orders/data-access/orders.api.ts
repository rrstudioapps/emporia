import { Observable } from 'rxjs';
import {
  CancelRequest,
  FulfillManyResult,
  FulfillRequest,
  OrderDetail,
  OrderPage,
  OrderQuery,
  OrderSummary,
  RefundRequest,
} from './orders.models';

/**
 * Orders contract. Filters, sorting and pagination are server-side; each action
 * returns the updated detail. Errors the UI expects: 403 (role not enabled),
 * 404 (missing order), 409 (the order status does not allow the action),
 * 422 (invalid data: refund amount, missing tracking).
 */
export abstract class OrdersApi {
  abstract list(query: OrderQuery): Observable<OrderPage>;
  /** All orders matching the filters (ignores pagination): used by the CSV export. */
  abstract export(query: Omit<OrderQuery, 'page' | 'pageSize'>): Observable<OrderSummary[]>;
  abstract get(id: string): Observable<OrderDetail>;
  /** Marks a paid order as shipped (permission `orders.manage`). */
  abstract fulfill(id: string, request: FulfillRequest): Observable<OrderDetail>;
  /** Full or partial refund (permission `orders.refund`). */
  abstract refund(id: string, request: RefundRequest): Observable<OrderDetail>;
  /** Cancels an order not yet shipped (permission `orders.manage`). */
  abstract cancel(id: string, request: CancelRequest): Observable<OrderDetail>;
  /** Marks several orders as shipped; skips those that cannot be shipped (permission `orders.manage`). */
  abstract fulfillMany(ids: string[]): Observable<FulfillManyResult>;
}
