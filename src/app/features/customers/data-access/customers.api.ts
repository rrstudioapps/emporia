import { Observable } from 'rxjs';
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
 * Customers contract. Filters, sorting and pagination are server-side; totals (orders, spent,
 * last order) are derived from the orders, net of refunds. Errors the UI expects:
 * 403 (needs `customers.write`), 404 (missing customer or note), 409 (email already used by another
 * customer), 422 (invalid field). There is no deletion: a customer has orders and tax obligations.
 */
export abstract class CustomersApi {
  abstract list(query: CustomerQuery): Observable<CustomerPage>;
  /** All customers matching the filters (ignores pagination): used by the CSV export. */
  abstract export(query: Omit<CustomerQuery, 'page' | 'pageSize'>): Observable<CustomerSummary[]>;
  /** ISO codes of the countries to choose from. */
  abstract countries(): Observable<string[]>;
  abstract get(id: string): Observable<CustomerDetail>;
  /** Changes name, email and country (permission `customers.write`). */
  abstract update(id: string, input: CustomerInput): Observable<CustomerDetail>;
  /** Marketing consent (permission `customers.write`). */
  abstract setMarketing(id: string, optIn: boolean): Observable<CustomerDetail>;
  abstract addNote(id: string, text: string): Observable<CustomerDetail>;
  abstract deleteNote(id: string, noteId: string): Observable<CustomerDetail>;
  abstract addTag(id: string, tag: string): Observable<CustomerDetail>;
  abstract removeTag(id: string, tag: string): Observable<CustomerDetail>;
  /** Adds the same tag to several customers (permission `customers.write`). */
  abstract addTagMany(input: AddTagManyInput): Observable<CustomerBulkResult>;
}
