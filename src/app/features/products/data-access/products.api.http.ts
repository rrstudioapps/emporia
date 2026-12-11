import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../../../core/api/api.config';
import { ProductStatus } from '../../../core/store/store.models';
import { ProductsApi } from './products.api';
import {
  ProductBulkResult,
  ProductDetail,
  ProductInput,
  ProductPage,
  ProductQuery,
  ProductSummary,
} from './products.models';

/**
 * Expects:
 *   GET    {baseUrl}/products?tab=&search=&category=&stock=&sort=name&direction=asc&page=1&pageSize=10 → ProductPage
 *   GET    {baseUrl}/products/export?…same filters… → ProductSummary[]
 *   GET    {baseUrl}/products/categories → string[]
 *   GET    {baseUrl}/products/:id → ProductDetail
 *   POST   {baseUrl}/products              ProductInput → ProductDetail (201)
 *   PUT    {baseUrl}/products/:id          ProductInput → ProductDetail
 *   DELETE {baseUrl}/products/:id          → 204
 *   POST   {baseUrl}/products/status       { ids, status } → ProductBulkResult
 *   POST   {baseUrl}/products/delete       { ids } → ProductBulkResult
 * The server must apply the same role rules as the UI (see core/auth/permissions.ts).
 */
@Injectable()
export class HttpProductsApi extends ProductsApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  list(query: ProductQuery): Observable<ProductPage> {
    return this.http.get<ProductPage>(`${this.baseUrl}/products`, { params: toParams(query) });
  }

  export(query: Omit<ProductQuery, 'page' | 'pageSize'>): Observable<ProductSummary[]> {
    return this.http.get<ProductSummary[]>(`${this.baseUrl}/products/export`, {
      params: toParams(query),
    });
  }

  categories(): Observable<string[]> {
    return this.http.get<string[]>(`${this.baseUrl}/products/categories`);
  }

  get(id: string): Observable<ProductDetail> {
    return this.http.get<ProductDetail>(`${this.baseUrl}/products/${encodeURIComponent(id)}`);
  }

  create(input: ProductInput): Observable<ProductDetail> {
    return this.http.post<ProductDetail>(`${this.baseUrl}/products`, input);
  }

  update(id: string, input: ProductInput): Observable<ProductDetail> {
    return this.http.put<ProductDetail>(
      `${this.baseUrl}/products/${encodeURIComponent(id)}`,
      input,
    );
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/products/${encodeURIComponent(id)}`);
  }

  setStatusMany(ids: string[], status: ProductStatus): Observable<ProductBulkResult> {
    return this.http.post<ProductBulkResult>(`${this.baseUrl}/products/status`, { ids, status });
  }

  deleteMany(ids: string[]): Observable<ProductBulkResult> {
    return this.http.post<ProductBulkResult>(`${this.baseUrl}/products/delete`, { ids });
  }
}

function toParams({ sort, ...filters }: Partial<ProductQuery>): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== '' && value !== 'all' && value !== undefined)
      params = params.set(key, String(value));
  }
  if (sort) params = params.set('sort', sort.field).set('direction', sort.direction);
  return params;
}
