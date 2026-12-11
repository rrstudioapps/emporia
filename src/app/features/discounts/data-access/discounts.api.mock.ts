import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AccessService } from '../../../core/auth/access.service';
import { mockForbidden } from '../../../core/mock/mock-access';
import { mockError, mockResponse } from '../../../core/mock/mock-response';
import { isRevenueOrder, refundedOf } from '../../../core/mock/store-data';
import { CATEGORIES } from '../../../core/mock/store-names';
import { StoreState } from '../../../core/mock/store-state';
import { Discount, Order, discountStatus } from '../../../core/store/store.models';
import { DiscountsApi } from './discounts.api';
import {
  DISCOUNT_TABS,
  DiscountBulkAction,
  DiscountBulkResult,
  DiscountDetail,
  DiscountInput,
  DiscountPage,
  DiscountProductOption,
  DiscountQuery,
  DiscountSortField,
  DiscountSummary,
  DiscountTab,
} from './discounts.models';
import { normalizeCode, validateDiscountInput } from './discounts.validation';

const CATEGORY_NAMES = CATEGORIES.map((c) => c.name);
const RECENT_ORDERS = 10;

/** Revenue and discount granted per code, from the current orders. */
interface Totals {
  revenue: number;
  discountTotal: number;
}

/**
 * Fake discount codes backend on the shared store state (core/mock/store-state.ts).
 * Uses = orders (of any status) with that code; revenue and discount granted = paid or fulfilled
 * orders only, revenue net of refunds. The status is derived from the dates and the `disabled` flag.
 * It applies the rules of a real server: permissions (403), missing code (404), code already in use
 * (409), invalid fields (422).
 */
@Injectable()
export class MockDiscountsApi extends DiscountsApi {
  private readonly access = inject(AccessService);
  private readonly store = inject(StoreState);

  list(query: DiscountQuery): Observable<DiscountPage> {
    return mockResponse(() => {
      const term = query.search.trim().toLowerCase();
      // The counts ignore the chosen tab, so each tab shows its own total.
      const base = this.rows().filter((r) => !term || r.code.toLowerCase().includes(term));
      const counts = Object.fromEntries(DISCOUNT_TABS.map((t) => [t.value, 0])) as Record<DiscountTab, number>;
      counts.all = base.length;
      for (const r of base) counts[r.status]++;
      const filtered = sortRows(
        base.filter((r) => query.tab === 'all' || r.status === query.tab),
        query,
      );
      const start = (query.page - 1) * query.pageSize;
      return {
        items: filtered.slice(start, start + query.pageSize),
        total: filtered.length,
        page: query.page,
        pageSize: query.pageSize,
        counts,
      };
    });
  }

  get(code: string): Observable<DiscountDetail> {
    if (!this.store.discount(code)) return mockError('This discount code no longer exists.', 404);
    return mockResponse(() => this.detail(code));
  }

  create(input: DiscountInput): Observable<DiscountDetail> {
    const denied = mockForbidden(this.access, 'discounts.manage');
    if (denied) return denied;
    const invalid = validateDiscountInput(input, CATEGORY_NAMES);
    if (invalid) return mockError(invalid, 422);
    if (this.store.discount(input.code)) return mockError(`The code ${input.code} already exists.`, 409);
    return mockResponse(() => {
      this.store.saveDiscount(toDiscount(input, false));
      return this.detail(input.code);
    });
  }

  update(code: string, input: DiscountInput): Observable<DiscountDetail> {
    const denied = mockForbidden(this.access, 'discounts.manage');
    if (denied) return denied;
    const existing = this.store.discount(code);
    if (!existing) return mockError('This discount code no longer exists.', 404);
    const invalid = validateDiscountInput(input, CATEGORY_NAMES);
    if (invalid) return mockError(invalid, 422);
    if (input.code !== existing.code) return mockError("A code can't be renamed. Create a new one instead.", 422);
    if (input.usageLimit !== null && input.usageLimit < existing.usageCount)
      return mockError(`The limit can't be lower than the ${existing.usageCount} uses so far.`, 422);
    return mockResponse(() => {
      this.store.saveDiscount(toDiscount(input, !!existing.disabled));
      return this.detail(existing.code);
    });
  }

  setDisabled(code: string, disabled: boolean): Observable<DiscountDetail> {
    const denied = mockForbidden(this.access, 'discounts.manage');
    if (denied) return denied;
    const existing = this.store.discount(code);
    if (!existing) return mockError('This discount code no longer exists.', 404);
    if (typeof disabled !== 'boolean') return mockError('Choose enabled or disabled.', 422);
    return mockResponse(() => {
      this.store.saveDiscount({ ...existing, disabled });
      return this.detail(existing.code);
    });
  }

  delete(code: string): Observable<void> {
    const denied = mockForbidden(this.access, 'discounts.manage');
    if (denied) return denied;
    if (!this.store.discount(code)) return mockError('This discount code no longer exists.', 404);
    return mockResponse(() => {
      this.store.removeDiscounts([code.toUpperCase()]);
    });
  }

  bulk(action: DiscountBulkAction, codes: string[]): Observable<DiscountBulkResult> {
    const denied = mockForbidden(this.access, 'discounts.manage');
    if (denied) return denied;
    if (!['enable', 'disable', 'delete'].includes(action)) return mockError('Choose an action.', 422);
    if (!Array.isArray(codes) || !codes.length) return mockError('Choose at least one code.', 422);
    return mockResponse(() => {
      const result: DiscountBulkResult = { done: [], skipped: [] };
      const toDelete: string[] = [];
      for (const raw of new Set(codes)) {
        const existing = this.store.discount(raw);
        if (!existing) {
          result.skipped.push({ code: raw, reason: 'This discount code no longer exists.' });
          continue;
        }
        if (action === 'delete') toDelete.push(existing.code);
        else this.store.saveDiscount({ ...existing, disabled: action === 'disable' });
        result.done.push(existing.code);
      }
      if (toDelete.length) this.store.removeDiscounts(toDelete);
      return result;
    });
  }

  categories(): Observable<string[]> {
    return mockResponse(() => [...CATEGORY_NAMES]);
  }

  searchProducts(search: string): Observable<DiscountProductOption[]> {
    return mockResponse(() => {
      const term = search.trim().toLowerCase();
      if (!term) return [];
      return this.store
        .current()
        .products.filter((p) => p.name.toLowerCase().includes(term) || p.sku.toLowerCase().includes(term))
        .slice(0, 8)
        .map((p) => ({ id: p.id, name: p.name, sku: p.sku, category: p.category }));
    });
  }

  // ── Internal ───────────────────────────────────────────────────────────

  /** Orders using each code, in a single pass. */
  private ordersByCode(): { orders: Map<string, Order[]>; totals: Map<string, Totals> } {
    const orders = new Map<string, Order[]>();
    const totals = new Map<string, Totals>();
    for (const o of this.store.current().orders) {
      if (!o.discountCode) continue;
      const list = orders.get(o.discountCode);
      if (list) list.push(o);
      else orders.set(o.discountCode, [o]);
      if (!isRevenueOrder(o)) continue;
      const t = totals.get(o.discountCode) ?? { revenue: 0, discountTotal: 0 };
      t.revenue += o.total - refundedOf(o);
      t.discountTotal += o.discount;
      totals.set(o.discountCode, t);
    }
    return { orders, totals };
  }

  private rows(): DiscountSummary[] {
    const { totals } = this.ordersByCode();
    const now = Date.now();
    return this.store.current().discounts.map((d) => this.summary(d, totals.get(d.code), now));
  }

  private summary(d: Discount, totals: Totals | undefined, now: number): DiscountSummary {
    const products = this.store.current().products;
    const scope = d.appliesTo ?? { kind: 'all' as const };
    return {
      code: d.code,
      type: d.type,
      value: d.value,
      status: discountStatus(d, now),
      disabled: !!d.disabled,
      appliesTo: {
        kind: scope.kind,
        categories: scope.categories ?? [],
        products: (scope.productIds ?? []).map((id) => ({
          id,
          name: products.find((p) => p.id === id)?.name ?? id,
        })),
      },
      minSubtotal: d.minSubtotal ?? null,
      minQuantity: d.minQuantity ?? null,
      usageCount: d.usageCount,
      usageLimit: d.usageLimit,
      oncePerCustomer: !!d.oncePerCustomer,
      startsAt: d.startsAt,
      endsAt: d.endsAt,
      revenue: totals?.revenue ?? 0,
      discountTotal: totals?.discountTotal ?? 0,
    };
  }

  private detail(code: string): DiscountDetail {
    const discount = this.store.discount(code)!;
    const { orders, totals } = this.ordersByCode();
    const used = [...(orders.get(discount.code) ?? [])].sort(
      (a, b) => b.createdAt.localeCompare(a.createdAt) || b.number - a.number,
    );
    return {
      ...this.summary(discount, totals.get(discount.code), Date.now()),
      orders: used.length,
      recentOrders: used.slice(0, RECENT_ORDERS).map((o) => ({
        id: o.id,
        number: o.number,
        createdAt: o.createdAt,
        customerName: this.store.customer(o.customerId)?.name ?? 'Unknown customer',
        status: o.status,
        paymentStatus: o.paymentStatus,
        total: o.total,
        refunded: refundedOf(o),
        discount: o.discount,
      })),
    };
  }
}

/** From the form to the store record (without uses: the state counts them). */
function toDiscount(input: DiscountInput, disabled: boolean): Discount {
  const code = normalizeCode(input.code);
  return {
    code,
    type: input.type,
    value: input.value,
    usageCount: 0,
    usageLimit: input.usageLimit,
    startsAt: new Date(input.startsAt).toISOString(),
    endsAt: input.endsAt === null ? null : new Date(input.endsAt).toISOString(),
    ...(disabled ? { disabled: true } : {}),
    ...(input.scope === 'categories'
      ? { appliesTo: { kind: 'categories' as const, categories: [...input.categories] } }
      : input.scope === 'products'
        ? { appliesTo: { kind: 'products' as const, productIds: [...input.productIds] } }
        : {}),
    ...(input.minSubtotal !== null ? { minSubtotal: input.minSubtotal } : {}),
    ...(input.minQuantity !== null ? { minQuantity: input.minQuantity } : {}),
    ...(input.oncePerCustomer ? { oncePerCustomer: true } : {}),
    status: 'active',
  };
}

function sortRows(list: DiscountSummary[], { sort }: Pick<DiscountQuery, 'sort'>): DiscountSummary[] {
  const dir = sort.direction === 'asc' ? 1 : -1;
  const compare = (a: DiscountSummary, b: DiscountSummary, field: DiscountSortField): number => {
    switch (field) {
      case 'code':
        return a.code.localeCompare(b.code);
      case 'usage':
        return a.usageCount - b.usageCount;
      case 'ends':
        // Codes that never expire count as "after everyone".
        return (a.endsAt ?? '9999').localeCompare(b.endsAt ?? '9999');
    }
  };
  return [...list].sort((a, b) => compare(a, b, sort.field) * dir || a.code.localeCompare(b.code));
}
