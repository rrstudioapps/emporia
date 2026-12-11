import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AccessService } from '../../../core/auth/access.service';
import { AuthService } from '../../../core/auth/auth.service';
import { mockForbidden } from '../../../core/mock/mock-access';
import { mockError, mockResponse } from '../../../core/mock/mock-response';
import { lowStockThreshold } from '../../../core/mock/low-stock';
import { isRevenueOrder } from '../../../core/mock/store-data';
import { CATEGORIES } from '../../../core/mock/store-names';
import { StoreState } from '../../../core/mock/store-state';
import { Product, ProductStatus, ProductVariant } from '../../../core/store/store.models';
import { ProductsApi } from './products.api';
import { validateProductInput } from './products.validation';
import {
  PRODUCT_TABS,
  ProductBulkResult,
  ProductDetail,
  ProductInput,
  ProductOption,
  ProductPage,
  ProductQuery,
  ProductRecentOrder,
  ProductStats,
  ProductSummary,
  ProductTab,
  ProductVariantDetail,
  variantTitle,
} from './products.models';

const STATUSES: readonly ProductStatus[] = ['active', 'draft', 'archived'];

/**
 * Fake products backend on the shared store state (core/mock/store-state.ts):
 * stock also changes with order refunds, sales come from the orders. It applies the
 * rules of a real server: permissions (403), missing product (404), duplicate SKU (409),
 * invalid fields (422).
 */
@Injectable()
export class MockProductsApi extends ProductsApi {
  private readonly access = inject(AccessService);
  private readonly auth = inject(AuthService);
  private readonly store = inject(StoreState);

  list(query: ProductQuery): Observable<ProductPage> {
    return mockResponse(() => {
      const threshold = lowStockThreshold();
      // The counts ignore the chosen tab, so each tab shows its own total.
      const base = this.filter({ ...query, tab: 'all' }, threshold);
      const counts = Object.fromEntries(PRODUCT_TABS.map((t) => [t.value, 0])) as Record<ProductTab, number>;
      counts.all = base.length;
      for (const p of base) counts[p.status]++;
      const filtered = sortProducts(
        base.filter((p) => query.tab === 'all' || p.status === query.tab),
        query,
      );
      const start = (query.page - 1) * query.pageSize;
      return {
        items: filtered.slice(start, start + query.pageSize),
        total: filtered.length,
        page: query.page,
        pageSize: query.pageSize,
        counts,
        lowStockThreshold: threshold,
      };
    });
  }

  export(query: Omit<ProductQuery, 'page' | 'pageSize'>): Observable<ProductSummary[]> {
    return mockResponse(() => sortProducts(this.filter(query, lowStockThreshold()), query));
  }

  categories(): Observable<string[]> {
    return mockResponse(() => CATEGORIES.map((c) => c.name));
  }

  get(id: string): Observable<ProductDetail> {
    const product = this.store.product(id);
    if (!product) return mockError('This product no longer exists.', 404);
    return mockResponse(() => this.detail(this.store.product(id) ?? product));
  }

  create(input: ProductInput): Observable<ProductDetail> {
    const denied = mockForbidden(this.access, 'products.write');
    if (denied) return denied;
    const invalid = validateProductInput(input, CATEGORIES.map((c) => c.name));
    if (invalid) return mockError(invalid, 422);
    const conflict = this.skuConflict(input, null);
    if (conflict) return mockError(conflict, 409);
    return mockResponse(() => {
      const product = toProduct(this.store.newProductId(), input, new Date().toISOString());
      this.store.saveProduct(product);
      return this.detail(product);
    });
  }

  update(id: string, input: ProductInput): Observable<ProductDetail> {
    const denied = mockForbidden(this.access, 'products.write');
    if (denied) return denied;
    const existing = this.store.product(id);
    if (!existing) return mockError('This product no longer exists.', 404);
    const invalid = validateProductInput(input, CATEGORIES.map((c) => c.name));
    if (invalid) return mockError(invalid, 422);
    const conflict = this.skuConflict(input, id);
    if (conflict) return mockError(conflict, 409);
    return mockResponse(() => {
      const product = toProduct(id, input, existing.createdAt, existing);
      this.store.saveProduct(product, { user: this.auth.user()?.name ?? null });
      return this.detail(product);
    });
  }

  delete(id: string): Observable<void> {
    const denied = mockForbidden(this.access, 'products.write');
    if (denied) return denied;
    if (!this.store.product(id)) return mockError('This product no longer exists.', 404);
    return mockResponse(() => {
      this.store.removeProducts([id]);
    });
  }

  setStatusMany(ids: string[], status: ProductStatus): Observable<ProductBulkResult> {
    const denied = mockForbidden(this.access, 'products.write');
    if (denied) return denied;
    if (!STATUSES.includes(status)) return mockError('Choose a valid status.', 422);
    return mockResponse(() =>
      this.bulk(ids, (product) => this.store.saveProduct({ ...product, status })),
    );
  }

  deleteMany(ids: string[]): Observable<ProductBulkResult> {
    const denied = mockForbidden(this.access, 'products.write');
    if (denied) return denied;
    return mockResponse(() => {
      const result = this.bulk(ids, () => undefined);
      this.store.removeProducts(result.done);
      return result;
    });
  }

  // ── Internal ───────────────────────────────────────────────────────────

  private bulk(ids: string[], apply: (product: Product) => void): ProductBulkResult {
    const result: ProductBulkResult = { done: [], skipped: [] };
    for (const id of new Set(ids)) {
      const product = this.store.product(id);
      if (!product) {
        result.skipped.push({ id, reason: 'This product no longer exists.' });
        continue;
      }
      apply(product);
      result.done.push(id);
    }
    return result;
  }

  /** A SKU is already in use if it belongs to another product or to a variant of another product (case-insensitive). */
  private skuConflict(input: ProductInput, ownId: string | null): string | null {
    const wanted = [input.sku, ...input.variants.map((v) => v.sku)].map((s) => s.trim().toUpperCase());
    const used = new Map<string, string>();
    for (const p of this.store.current().products) {
      if (p.id === ownId) continue;
      for (const sku of [p.sku, ...p.variants.map((v) => v.sku)]) used.set(sku.toUpperCase(), p.name);
    }
    const hit = wanted.find((sku) => used.has(sku));
    return hit ? `The SKU ${hit} is already used by "${used.get(hit)}".` : null;
  }

  private summary(p: Product, sold: Map<string, number>, threshold: number): ProductSummary {
    const prices = [p.price, ...p.variants.map((v) => v.price ?? p.price)];
    const stocks = p.variants.map((v) => v.stock);
    return {
      id: p.id,
      name: p.name,
      sku: p.sku,
      category: p.category,
      status: p.status,
      priceMin: Math.min(...prices),
      priceMax: Math.max(...prices),
      ...(p.compareAtPrice ? { compareAtPrice: p.compareAtPrice } : {}),
      stock: stocks.reduce((a, b) => a + b, 0),
      variantCount: p.variants.length,
      lowVariants: stocks.filter((s) => s > 0 && s <= threshold).length,
      outVariants: stocks.filter((s) => s === 0).length,
      sold: sold.get(p.id) ?? 0,
    };
  }

  private filter(q: Omit<ProductQuery, 'sort' | 'page' | 'pageSize'>, threshold: number): ProductSummary[] {
    const term = q.search.trim().toLowerCase();
    const sold = this.store.unitsSold();
    const out: ProductSummary[] = [];
    for (const p of this.store.current().products) {
      if (q.tab !== 'all' && p.status !== q.tab) continue;
      if (q.category !== 'all' && p.category !== q.category) continue;
      if (
        term &&
        !(
          p.name.toLowerCase().includes(term) ||
          p.sku.toLowerCase().includes(term) ||
          p.variants.some((v) => v.sku.toLowerCase().includes(term))
        )
      )
        continue;
      const s = this.summary(p, sold, threshold);
      if (!matchesStock(s, q.stock)) continue;
      out.push(s);
    }
    return out;
  }

  private detail(p: Product): ProductDetail {
    const options = optionsOf(p);
    return {
      id: p.id,
      name: p.name,
      description: p.description ?? '',
      category: p.category,
      status: p.status,
      price: p.price,
      compareAtPrice: p.compareAtPrice ?? null,
      cost: p.cost,
      sku: p.sku,
      options,
      variants: p.variants.map((v): ProductVariantDetail => ({
        sku: v.sku,
        title: v.title,
        options: displayOptions(v.options),
        price: v.price ?? null,
        stock: v.stock,
      })),
      createdAt: p.createdAt,
      stats: this.stats(p.id),
    };
  }

  private stats(productId: string): ProductStats {
    let unitsSold = 0;
    let revenue = 0;
    let ordersCount = 0;
    const recent: ProductRecentOrder[] = [];
    for (const o of this.store.current().orders) {
      const lines = o.items.filter((it) => it.productId === productId);
      if (!lines.length) continue;
      ordersCount++;
      const quantity = lines.reduce((sum, it) => sum + it.quantity, 0);
      if (isRevenueOrder(o)) {
        unitsSold += quantity;
        revenue += lines.reduce((sum, it) => sum + it.quantity * it.unitPrice, 0);
      }
      recent.push({
        id: o.id,
        number: o.number,
        createdAt: o.createdAt,
        status: o.status,
        paymentStatus: o.paymentStatus,
        quantity,
      });
    }
    recent.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.number - a.number);
    return { unitsSold, revenue, ordersCount, recentOrders: recent.slice(0, 5) };
  }
}

function matchesStock(p: ProductSummary, filter: ProductQuery['stock']): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'out':
      return p.stock === 0;
    case 'low':
      return p.stock > 0 && p.lowVariants + p.outVariants > 0;
    case 'in_stock':
      return p.stock > 0 && p.lowVariants + p.outVariants === 0;
  }
}

function sortProducts(list: ProductSummary[], { sort }: Pick<ProductQuery, 'sort'>): ProductSummary[] {
  const dir = sort.direction === 'asc' ? 1 : -1;
  const value = (p: ProductSummary) =>
    sort.field === 'price' ? p.priceMin : sort.field === 'stock' ? p.stock : sort.field === 'sold' ? p.sold : 0;
  // On equal value the name decides (then the id), so the row order is stable.
  return [...list].sort((a, b) => {
    const diff = sort.field === 'name' ? a.name.localeCompare(b.name) : value(a) - value(b);
    return diff * dir || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
  });
}

/** "size" → "Size": the generated data uses lowercase keys, the form proper names. */
const displayName = (key: string): string => key.charAt(0).toUpperCase() + key.slice(1);

function displayOptions(options: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(options).map(([k, v]) => [displayName(k), v]));
}

/** Options of a product derived from its variants (name and values, in the order they appear). */
export function optionsOf(p: Product): ProductOption[] {
  const out: ProductOption[] = [];
  for (const v of p.variants) {
    for (const [key, value] of Object.entries(v.options)) {
      const name = displayName(key);
      let option = out.find((o) => o.name === name);
      if (!option) out.push((option = { name, values: [] }));
      if (!option.values.includes(value)) option.values.push(value);
    }
  }
  return out;
}

/** `previous` (when editing): variants that keep existing (same SKU) retain `incoming` and `initialStock`. */
function toProduct(id: string, input: ProductInput, createdAt: string, previous?: Product): Product {
  const description = input.description.trim();
  return {
    id,
    name: input.name.trim(),
    ...(description ? { description } : {}),
    sku: input.sku.trim().toUpperCase(),
    category: input.category,
    price: input.price,
    ...(input.compareAtPrice ? { compareAtPrice: input.compareAtPrice } : {}),
    cost: input.cost,
    status: input.status,
    variants: input.variants.map((v): ProductVariant => {
      const sku = v.sku.trim().toUpperCase();
      const old = previous?.variants.find((x) => x.sku.toUpperCase() === sku);
      return {
        sku,
        title: variantTitle(input.options, v.options),
        options: { ...v.options },
        ...(v.price !== null ? { price: v.price } : {}),
        stock: v.stock,
        initialStock: old ? old.initialStock : v.stock,
        ...(old?.incoming ? { incoming: old.incoming } : {}),
      };
    }),
    createdAt,
  };
}
