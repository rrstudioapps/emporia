import { Observable } from 'rxjs';
import {
  ProductBulkResult,
  ProductDetail,
  ProductInput,
  ProductPage,
  ProductQuery,
  ProductSummary,
} from './products.models';
import { ProductStatus } from '../../../core/store/store.models';

/**
 * Products contract. Filters, sorting and pagination are server-side. Errors the UI
 * expects: 403 (needs `products.write`), 404 (missing product), 409 (SKU already in use, also by a
 * variant of another product), 422 (invalid fields).
 */
export abstract class ProductsApi {
  abstract list(query: ProductQuery): Observable<ProductPage>;
  /** All products matching the filters (ignores pagination): used by the CSV export. */
  abstract export(query: Omit<ProductQuery, 'page' | 'pageSize'>): Observable<ProductSummary[]>;
  /** Category names, for the filter and the form. */
  abstract categories(): Observable<string[]>;
  abstract get(id: string): Observable<ProductDetail>;
  abstract create(input: ProductInput): Observable<ProductDetail>;
  abstract update(id: string, input: ProductInput): Observable<ProductDetail>;
  abstract delete(id: string): Observable<void>;
  /** Changes the status of several products (permission `products.write`). */
  abstract setStatusMany(ids: string[], status: ProductStatus): Observable<ProductBulkResult>;
  /** Deletes several products; past orders remain (permission `products.write`). */
  abstract deleteMany(ids: string[]): Observable<ProductBulkResult>;
}
