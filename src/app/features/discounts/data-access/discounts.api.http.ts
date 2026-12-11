import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../../../core/api/api.config';
import { DiscountsApi } from './discounts.api';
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
 * Expects:
 *   GET    {baseUrl}/discounts?tab=&search=&sort=code&direction=asc&page=1&pageSize=25 → DiscountPage
 *   GET    {baseUrl}/discounts/categories → string[]
 *   GET    {baseUrl}/discounts/products?search= → DiscountProductOption[]
 *   POST   {baseUrl}/discounts/bulk            { action, codes } → DiscountBulkResult
 *   POST   {baseUrl}/discounts                 DiscountInput → DiscountDetail   (409 if the code exists)
 *   GET    {baseUrl}/discounts/:code → DiscountDetail
 *   PUT    {baseUrl}/discounts/:code           DiscountInput → DiscountDetail
 *   PATCH  {baseUrl}/discounts/:code           { disabled } → DiscountDetail
 *   DELETE {baseUrl}/discounts/:code → 204
 * The server must apply the same role rules as the UI (see core/auth/permissions.ts).
 */
@Injectable()
export class HttpDiscountsApi extends DiscountsApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  private url(code: string): string {
    return `${this.baseUrl}/discounts/${encodeURIComponent(code)}`;
  }

  list({ tab, sort, search, page, pageSize }: DiscountQuery): Observable<DiscountPage> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (tab !== 'all') params = params.set('tab', tab);
    if (search) params = params.set('search', search);
    params = params.set('sort', sort.field).set('direction', sort.direction);
    return this.http.get<DiscountPage>(`${this.baseUrl}/discounts`, { params });
  }

  get(code: string): Observable<DiscountDetail> {
    return this.http.get<DiscountDetail>(this.url(code));
  }

  create(input: DiscountInput): Observable<DiscountDetail> {
    return this.http.post<DiscountDetail>(`${this.baseUrl}/discounts`, input);
  }

  update(code: string, input: DiscountInput): Observable<DiscountDetail> {
    return this.http.put<DiscountDetail>(this.url(code), input);
  }

  setDisabled(code: string, disabled: boolean): Observable<DiscountDetail> {
    return this.http.patch<DiscountDetail>(this.url(code), { disabled });
  }

  delete(code: string): Observable<void> {
    return this.http.delete<void>(this.url(code));
  }

  bulk(action: DiscountBulkAction, codes: string[]): Observable<DiscountBulkResult> {
    return this.http.post<DiscountBulkResult>(`${this.baseUrl}/discounts/bulk`, { action, codes });
  }

  categories(): Observable<string[]> {
    return this.http.get<string[]>(`${this.baseUrl}/discounts/categories`);
  }

  searchProducts(search: string): Observable<DiscountProductOption[]> {
    return this.http.get<DiscountProductOption[]>(`${this.baseUrl}/discounts/products`, {
      params: new HttpParams().set('search', search),
    });
  }
}
