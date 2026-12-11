import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../../../core/api/api.config';
import { CustomersApi } from './customers.api';
import {
  AddTagManyInput,
  CustomerBulkResult,
  CustomerDetail,
  CustomerInput,
  CustomerPage,
  CustomerQuery,
  CustomerSummary,
} from './customers.models';

/**
 * Expects:
 *   GET    {baseUrl}/customers?segment=&search=&country=&sort=name&direction=asc&page=1&pageSize=10 → CustomerPage
 *   GET    {baseUrl}/customers/export?…same filters… → CustomerSummary[]
 *   GET    {baseUrl}/customers/countries → string[]
 *   GET    {baseUrl}/customers/:id → CustomerDetail
 *   PATCH  {baseUrl}/customers/:id             CustomerInput → CustomerDetail
 *   PUT    {baseUrl}/customers/:id/marketing   { optIn } → CustomerDetail
 *   POST   {baseUrl}/customers/:id/notes       { text } → CustomerDetail
 *   DELETE {baseUrl}/customers/:id/notes/:noteId → CustomerDetail
 *   POST   {baseUrl}/customers/:id/tags        { tag } → CustomerDetail
 *   DELETE {baseUrl}/customers/:id/tags/:tag → CustomerDetail
 *   POST   {baseUrl}/customers/tags            AddTagManyInput → CustomerBulkResult
 * The server must apply the same role rules as the UI (see core/auth/permissions.ts).
 */
@Injectable()
export class HttpCustomersApi extends CustomersApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  private url(id: string, path = ''): string {
    return `${this.baseUrl}/customers/${encodeURIComponent(id)}${path}`;
  }

  list(query: CustomerQuery): Observable<CustomerPage> {
    return this.http.get<CustomerPage>(`${this.baseUrl}/customers`, { params: toParams(query) });
  }

  export(query: Omit<CustomerQuery, 'page' | 'pageSize'>): Observable<CustomerSummary[]> {
    return this.http.get<CustomerSummary[]>(`${this.baseUrl}/customers/export`, { params: toParams(query) });
  }

  countries(): Observable<string[]> {
    return this.http.get<string[]>(`${this.baseUrl}/customers/countries`);
  }

  get(id: string): Observable<CustomerDetail> {
    return this.http.get<CustomerDetail>(this.url(id));
  }

  update(id: string, input: CustomerInput): Observable<CustomerDetail> {
    return this.http.patch<CustomerDetail>(this.url(id), input);
  }

  setMarketing(id: string, optIn: boolean): Observable<CustomerDetail> {
    return this.http.put<CustomerDetail>(this.url(id, '/marketing'), { optIn });
  }

  addNote(id: string, text: string): Observable<CustomerDetail> {
    return this.http.post<CustomerDetail>(this.url(id, '/notes'), { text });
  }

  deleteNote(id: string, noteId: string): Observable<CustomerDetail> {
    return this.http.delete<CustomerDetail>(this.url(id, `/notes/${encodeURIComponent(noteId)}`));
  }

  addTag(id: string, tag: string): Observable<CustomerDetail> {
    return this.http.post<CustomerDetail>(this.url(id, '/tags'), { tag });
  }

  removeTag(id: string, tag: string): Observable<CustomerDetail> {
    return this.http.delete<CustomerDetail>(this.url(id, `/tags/${encodeURIComponent(tag)}`));
  }

  addTagMany(input: AddTagManyInput): Observable<CustomerBulkResult> {
    return this.http.post<CustomerBulkResult>(`${this.baseUrl}/customers/tags`, input);
  }
}

function toParams({ tab, sort, ...filters }: Partial<CustomerQuery>): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== '' && value !== 'all' && value !== undefined) params = params.set(key, String(value));
  }
  if (tab && tab !== 'all') params = params.set('segment', tab);
  if (sort) params = params.set('sort', sort.field).set('direction', sort.direction);
  return params;
}
