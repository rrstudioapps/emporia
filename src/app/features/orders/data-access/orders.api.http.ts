import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../../../core/api/api.config';
import { OrdersApi } from './orders.api';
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
 * Expects:
 *   GET  {baseUrl}/orders?tab=&search=&customerId=&channel=&period=&sort=createdAt&direction=desc&page=1&pageSize=10 → OrderPage
 *   GET  {baseUrl}/orders/export?…same filters… → OrderSummary[]
 *   GET  {baseUrl}/orders/:id → OrderDetail
 *   POST {baseUrl}/orders/:id/fulfill   FulfillRequest → OrderDetail
 *   POST {baseUrl}/orders/:id/refund    RefundRequest → OrderDetail
 *   POST {baseUrl}/orders/:id/cancel    CancelRequest → OrderDetail
 *   POST {baseUrl}/orders/fulfill       { ids } → FulfillManyResult
 * The server must apply the same role rules as the UI (see core/auth/permissions.ts).
 */
@Injectable()
export class HttpOrdersApi extends OrdersApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  list(query: OrderQuery): Observable<OrderPage> {
    return this.http.get<OrderPage>(`${this.baseUrl}/orders`, { params: toParams(query) });
  }

  export(query: Omit<OrderQuery, 'page' | 'pageSize'>): Observable<OrderSummary[]> {
    return this.http.get<OrderSummary[]>(`${this.baseUrl}/orders/export`, {
      params: toParams(query),
    });
  }

  get(id: string): Observable<OrderDetail> {
    return this.http.get<OrderDetail>(`${this.baseUrl}/orders/${encodeURIComponent(id)}`);
  }

  fulfill(id: string, request: FulfillRequest): Observable<OrderDetail> {
    return this.http.post<OrderDetail>(
      `${this.baseUrl}/orders/${encodeURIComponent(id)}/fulfill`,
      request,
    );
  }

  refund(id: string, request: RefundRequest): Observable<OrderDetail> {
    return this.http.post<OrderDetail>(
      `${this.baseUrl}/orders/${encodeURIComponent(id)}/refund`,
      request,
    );
  }

  cancel(id: string, request: CancelRequest): Observable<OrderDetail> {
    return this.http.post<OrderDetail>(
      `${this.baseUrl}/orders/${encodeURIComponent(id)}/cancel`,
      request,
    );
  }

  fulfillMany(ids: string[]): Observable<FulfillManyResult> {
    return this.http.post<FulfillManyResult>(`${this.baseUrl}/orders/fulfill`, { ids });
  }
}

function toParams({ sort, ...filters }: Partial<OrderQuery>): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== '' && value !== 'all' && value !== undefined)
      params = params.set(key, String(value));
  }
  if (sort) params = params.set('sort', sort.field).set('direction', sort.direction);
  return params;
}
