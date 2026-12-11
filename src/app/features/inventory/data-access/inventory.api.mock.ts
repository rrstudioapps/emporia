import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AccessService } from '../../../core/auth/access.service';
import { AuthService } from '../../../core/auth/auth.service';
import { StockLevel, lowStockThreshold, stockLevel } from '../../../core/mock/low-stock';
import { mockForbidden } from '../../../core/mock/mock-access';
import { mockError, mockResponse } from '../../../core/mock/mock-response';
import { getStoreData, isCommittedOrder } from '../../../core/mock/store-data';
import { CATEGORIES } from '../../../core/mock/store-names';
import { StoreState } from '../../../core/mock/store-state';
import { addMockNotification } from '../../../core/notifications/notifications.api.mock';
import { storage } from '../../../core/storage/local-storage';
import { Product, ProductVariant } from '../../../core/store/store.models';
import { InventoryApi } from './inventory.api';
import { validateAdjustment } from './inventory.validation';
import {
  AddStockManyInput,
  AdjustInput,
  AdjustReason,
  INVENTORY_LIMITS,
  INVENTORY_TABS,
  InventoryBulkResult,
  InventoryHistory,
  InventoryItem,
  InventoryPage,
  InventoryQuery,
  InventoryTab,
  StockMovement,
  adjustedStock,
} from './inventory.models';

/**
 * Fake inventory backend on the shared store state (core/mock/store-state.ts): a
 * correction changes the same stock that Products shows, and refunds or cancellations with restock
 * of orders appear in the history. The sales in the history are derived from the generated orders.
 * It applies the rules of a real server: permissions (403), missing variant (404), invalid quantity
 * or negative stock (422).
 */
@Injectable()
export class MockInventoryApi extends InventoryApi {
  private readonly access = inject(AccessService);
  private readonly auth = inject(AuthService);
  private readonly store = inject(StoreState);

  list(query: InventoryQuery): Observable<InventoryPage> {
    return mockResponse(() => {
      const threshold = lowStockThreshold();
      // The counts ignore the chosen tab, so each tab shows its own total.
      const base = this.filter({ ...query, tab: 'all' }, threshold);
      const counts = Object.fromEntries(INVENTORY_TABS.map((t) => [t.value, 0])) as Record<InventoryTab, number>;
      counts.all = base.length;
      for (const item of base) {
        if (item.level === 'low') counts.low++;
        else if (item.level === 'out') counts.out++;
      }
      const filtered = sortItems(
        base.filter((i) => matchesTab(i.level, query.tab)),
        query,
      );
      const start = (query.page - 1) * query.pageSize;
      const product = query.product ? this.store.product(query.product) : undefined;
      return {
        items: filtered.slice(start, start + query.pageSize),
        total: filtered.length,
        page: query.page,
        pageSize: query.pageSize,
        counts,
        lowStockThreshold: threshold,
        product: product ? { id: product.id, name: product.name } : null,
      };
    });
  }

  export(query: Omit<InventoryQuery, 'page' | 'pageSize'>): Observable<InventoryItem[]> {
    return mockResponse(() => sortItems(this.filter(query, lowStockThreshold()), query));
  }

  categories(): Observable<string[]> {
    return mockResponse(() => CATEGORIES.map((c) => c.name));
  }

  history(sku: string): Observable<InventoryHistory> {
    if (!this.store.variant(sku)) return mockError('This variant no longer exists.', 404);
    return mockResponse(() => {
      const found = this.store.variant(sku);
      if (!found) throw new Error('variant removed');
      const movements = this.movements(sku);
      return {
        item: this.toItem(found.product, found.variant, this.committed(), lowStockThreshold()),
        movements: movements.slice(0, INVENTORY_LIMITS.historyMax),
        total: movements.length,
      };
    });
  }

  adjust(sku: string, input: AdjustInput): Observable<InventoryItem> {
    const denied = mockForbidden(this.access, 'inventory.adjust');
    if (denied) return denied;
    const found = this.store.variant(sku);
    if (!found) return mockError('This variant no longer exists.', 404);
    const problem = this.problem(input, found.variant.stock);
    if (problem) return mockError(problem, 422);
    return mockResponse(() => {
      this.apply(sku, adjustedStock(found.variant.stock, input.mode, input.quantity)!, input.reason, input.note);
      const now = this.store.variant(sku)!;
      return this.toItem(now.product, now.variant, this.committed(), lowStockThreshold());
    });
  }

  addStockMany(input: AddStockManyInput): Observable<InventoryBulkResult> {
    const denied = mockForbidden(this.access, 'inventory.adjust');
    if (denied) return denied;
    const problem = validateAdjustment({ mode: 'add', ...input });
    if (problem) return mockError(problem, 422);
    return mockResponse(() => {
      const result: InventoryBulkResult = { done: [], skipped: [] };
      for (const sku of new Set(input.skus)) {
        const found = this.store.variant(sku);
        if (!found) {
          result.skipped.push({ sku, reason: 'This variant no longer exists.' });
          continue;
        }
        this.apply(sku, found.variant.stock + input.quantity, input.reason, input.note);
        result.done.push(sku);
      }
      return result;
    });
  }

  // ── Internal ───────────────────────────────────────────────────────────

  /** 422 for an invalid shape or for a stock that would end up negative or unchanged. */
  private problem(input: AdjustInput, current: number): string | null {
    const invalid = validateAdjustment(input);
    if (invalid) return invalid;
    const next = adjustedStock(current, input.mode, input.quantity)!;
    if (next < 0) return `Can't remove ${input.quantity}: only ${current} in stock.`;
    if (next === current) return `The stock is already ${current}.`;
    return null;
  }

  /** Applies the correction and, if it brings the variant below the threshold, adds the "low stock" notification. */
  private apply(sku: string, stock: number, reason: AdjustReason, note: string): void {
    const before = this.store.variant(sku)!;
    const threshold = lowStockThreshold();
    this.store.adjustStock(sku, stock, { reason, note: note.trim(), user: this.auth.user()?.name ?? null });
    const wasFine = before.variant.stock > threshold;
    if (wasFine && stock <= threshold && before.product.status === 'active' && alertsEnabled()) {
      const name = `${before.product.name}${before.variant.title === 'Default' ? '' : ` (${before.variant.title})`}`;
      addMockNotification({
        kind: 'low_stock',
        title: stock === 0 ? `${name} is out of stock` : `${name} is running low: ${stock} left`,
        link: `/inventory?q=${encodeURIComponent(sku)}`,
      });
    }
  }

  /** Units in paid orders not yet shipped, per SKU. */
  private committed(): Map<string, number> {
    const out = new Map<string, number>();
    for (const o of this.store.current().orders) {
      if (o.status !== 'paid') continue;
      for (const it of o.items) out.set(it.variantSku, (out.get(it.variantSku) ?? 0) + it.quantity);
    }
    return out;
  }

  private toItem(p: Product, v: ProductVariant, committed: Map<string, number>, threshold: number): InventoryItem {
    return {
      sku: v.sku,
      productId: p.id,
      productName: p.name,
      variantTitle: v.title,
      category: p.category,
      available: v.stock,
      committed: committed.get(v.sku) ?? 0,
      incoming: v.incoming ?? null,
      level: stockLevel(v.stock, threshold),
    };
  }

  private filter(q: Omit<InventoryQuery, 'sort' | 'page' | 'pageSize'>, threshold: number): InventoryItem[] {
    const term = q.search.trim().toLowerCase();
    const committed = this.committed();
    const out: InventoryItem[] = [];
    for (const p of this.store.current().products) {
      if (q.product && p.id !== q.product) continue;
      if (q.category !== 'all' && p.category !== q.category) continue;
      for (const v of p.variants) {
        if (
          term &&
          !(
            p.name.toLowerCase().includes(term) ||
            v.sku.toLowerCase().includes(term) ||
            v.title.toLowerCase().includes(term)
          )
        )
          continue;
        const item = this.toItem(p, v, committed, threshold);
        if (matchesTab(item.level, q.tab)) out.push(item);
      }
    }
    return out;
  }

  /**
   * Movements of a variant, newest first. Sales come from the generated orders (the same ones
   * the starting stock is computed from), the rest from what the user did.
   */
  private movements(sku: string): StockMovement[] {
    const out: StockMovement[] = [];
    for (const o of getStoreData().orders) {
      if (!isCommittedOrder(o)) continue;
      const quantity = o.items.filter((it) => it.variantSku === sku).reduce((sum, it) => sum + it.quantity, 0);
      if (quantity > 0)
        out.push({
          id: `sale_${o.id}`,
          at: o.createdAt,
          delta: -quantity,
          kind: 'sale',
          orderId: o.id,
          orderNumber: o.number,
          user: null,
        });
    }
    for (const e of this.store.ledgerOf(sku)) {
      const order = e.orderId ? this.store.order(e.orderId) : undefined;
      out.push({
        id: e.id,
        at: e.at,
        delta: e.delta,
        kind: e.kind,
        ...(e.reason ? { reason: e.reason as AdjustReason } : {}),
        ...(e.note ? { note: e.note } : {}),
        ...(order ? { orderId: order.id, orderNumber: order.number } : {}),
        user: e.user,
      });
    }
    return out.sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
  }
}

/** Low-stock notifications respect the preferences switch (on if it was never touched). */
function alertsEnabled(): boolean {
  const prefs = storage.get<{ lowStockAlerts?: unknown } | null>('mock.notifications', null);
  return prefs?.lowStockAlerts !== false;
}

function matchesTab(level: StockLevel, tab: InventoryTab): boolean {
  return tab === 'all' || (tab === 'low' ? level === 'low' : level === 'out');
}

function sortItems(list: InventoryItem[], { sort }: Pick<InventoryQuery, 'sort'>): InventoryItem[] {
  const dir = sort.direction === 'asc' ? 1 : -1;
  const byName = (a: InventoryItem, b: InventoryItem) =>
    a.productName.localeCompare(b.productName) || a.variantTitle.localeCompare(b.variantTitle) || a.sku.localeCompare(b.sku);
  // On equal value the name decides (then the SKU), so the row order is stable.
  return [...list].sort((a, b) => {
    const diff =
      sort.field === 'name' ? byName(a, b) : sort.field === 'available' ? a.available - b.available : a.committed - b.committed;
    return diff * dir || byName(a, b);
  });
}
