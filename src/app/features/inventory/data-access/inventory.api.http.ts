import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../../../core/api/api.config';
import { InventoryApi } from './inventory.api';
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
 * Expects:
 *   GET  {baseUrl}/inventory?tab=&search=&category=&product=&sort=name&direction=asc&page=1&pageSize=10 → InventoryPage
 *   GET  {baseUrl}/inventory/export?…same filters… → InventoryItem[]
 *   GET  {baseUrl}/inventory/categories → string[]
 *   GET  {baseUrl}/inventory/:sku/history → InventoryHistory
 *   POST {baseUrl}/inventory/:sku/adjust   AdjustInput → InventoryItem
 *   POST {baseUrl}/inventory/add           AddStockManyInput → InventoryBulkResult
 * The server must apply the same role rules as the UI (see core/auth/permissions.ts).
 */
@Injectable()
export class HttpInventoryApi extends InventoryApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  list(query: InventoryQuery): Observable<InventoryPage> {
    return this.http.get<InventoryPage>(`${this.baseUrl}/inventory`, { params: toParams(query) });
  }

  export(query: Omit<InventoryQuery, 'page' | 'pageSize'>): Observable<InventoryItem[]> {
    return this.http.get<InventoryItem[]>(`${this.baseUrl}/inventory/export`, { params: toParams(query) });
  }

  categories(): Observable<string[]> {
    return this.http.get<string[]>(`${this.baseUrl}/inventory/categories`);
  }

  history(sku: string): Observable<InventoryHistory> {
    return this.http.get<InventoryHistory>(`${this.baseUrl}/inventory/${encodeURIComponent(sku)}/history`);
  }

  adjust(sku: string, input: AdjustInput): Observable<InventoryItem> {
    return this.http.post<InventoryItem>(`${this.baseUrl}/inventory/${encodeURIComponent(sku)}/adjust`, input);
  }

  addStockMany(input: AddStockManyInput): Observable<InventoryBulkResult> {
    return this.http.post<InventoryBulkResult>(`${this.baseUrl}/inventory/add`, input);
  }
}

function toParams({ sort, ...filters }: Partial<InventoryQuery>): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== '' && value !== 'all' && value !== undefined) params = params.set(key, String(value));
  }
  if (sort) params = params.set('sort', sort.field).set('direction', sort.direction);
  return params;
}
