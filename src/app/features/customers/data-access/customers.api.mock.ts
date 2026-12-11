import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AccessService } from '../../../core/auth/access.service';
import { AuthService } from '../../../core/auth/auth.service';
import { mockForbidden } from '../../../core/mock/mock-access';
import { mockError, mockResponse } from '../../../core/mock/mock-response';
import { isRevenueOrder, refundedOf } from '../../../core/mock/store-data';
import { COUNTRIES } from '../../../core/mock/store-names';
import { StoreState } from '../../../core/mock/store-state';
import { Customer } from '../../../core/store/store.models';
import { shippingAddressFor } from '../../orders/data-access/orders.mock-data';
import { CustomersApi } from './customers.api';
import {
  AddTagManyInput,
  CUSTOMER_LIMITS,
  CUSTOMER_RULES,
  CUSTOMER_TABS,
  CustomerBulkResult,
  CustomerDetail,
  CustomerInput,
  CustomerPage,
  CustomerQuery,
  CustomerSegment,
  CustomerSegmentTag,
  CustomerSortField,
  CustomerSummary,
} from './customers.models';
import { normalizeTag, validateCustomerInput, validateNote, validateTag } from './customers.validation';

const DAY = 86_400_000;
const COUNTRY_CODES = COUNTRIES.map((c) => c.code);
const regions = new Intl.DisplayNames(['en'], { type: 'region' });

/** Totals of a customer derived from their orders. */
interface Totals {
  orders: number;
  /** Paid or fulfilled orders (those that count as revenue). */
  paidOrders: number;
  totalSpent: number;
  firstOrderAt: string | null;
  lastOrderAt: string | null;
}

/**
 * Fake customers backend on the shared store state (core/mock/store-state.ts): orders,
 * total spent and last order come from the current orders, so a refund changes the total
 * spent. It applies the rules of a real server: permissions (403), missing customer or note (404),
 * email already in use (409), invalid fields (422).
 *
 * Segments (they can overlap): New = first order in the last 30 days; Returning = at least
 * 2 orders; VIP = the top 5% by spend (among those who spent anything; on equal spend
 * they all get in); At risk = at least 2 orders but the last one is 180 days old or more; Subscribed =
 * marketing consent. "Orders" are all the customer's orders, whatever the status.
 */
@Injectable()
export class MockCustomersApi extends CustomersApi {
  private readonly access = inject(AccessService);
  private readonly auth = inject(AuthService);
  private readonly store = inject(StoreState);

  list(query: CustomerQuery): Observable<CustomerPage> {
    return mockResponse(() => {
      const { rows, vipThreshold } = this.rows();
      // The counts ignore the chosen tab, so each tab shows its own total.
      const base = filterRows(rows, { ...query, tab: 'all' });
      const counts = Object.fromEntries(CUSTOMER_TABS.map((t) => [t.value, 0])) as Record<CustomerSegment, number>;
      counts.all = base.length;
      for (const r of base) {
        for (const s of r.segments) counts[s]++;
      }
      const filtered = sortRows(
        base.filter((r) => query.tab === 'all' || r.segments.includes(query.tab)),
        query,
      );
      const start = (query.page - 1) * query.pageSize;
      return {
        items: filtered.slice(start, start + query.pageSize),
        total: filtered.length,
        page: query.page,
        pageSize: query.pageSize,
        counts,
        vipThreshold,
      };
    });
  }

  export(query: Omit<CustomerQuery, 'page' | 'pageSize'>): Observable<CustomerSummary[]> {
    return mockResponse(() => sortRows(filterRows(this.rows().rows, query), query));
  }

  countries(): Observable<string[]> {
    return mockResponse(() => [...COUNTRY_CODES].sort((a, b) => regionName(a).localeCompare(regionName(b))));
  }

  get(id: string): Observable<CustomerDetail> {
    if (!this.store.customer(id)) return mockError('This customer no longer exists.', 404);
    return mockResponse(() => this.detail(id));
  }

  update(id: string, input: CustomerInput): Observable<CustomerDetail> {
    const denied = mockForbidden(this.access, 'customers.write');
    if (denied) return denied;
    if (!this.store.customer(id)) return mockError('This customer no longer exists.', 404);
    const invalid = validateCustomerInput(input, COUNTRY_CODES);
    if (invalid) return mockError(invalid, 422);
    const email = input.email.trim().toLowerCase();
    const other = this.store.current().customers.find((c) => c.id !== id && c.email.toLowerCase() === email);
    if (other) return mockError(`The email ${email} is already used by ${other.name}.`, 409);
    return mockResponse(() => {
      this.store.updateCustomer(id, { name: input.name.trim(), email, country: input.country });
      return this.detail(id);
    });
  }

  setMarketing(id: string, optIn: boolean): Observable<CustomerDetail> {
    const denied = mockForbidden(this.access, 'customers.write');
    if (denied) return denied;
    if (!this.store.customer(id)) return mockError('This customer no longer exists.', 404);
    if (typeof optIn !== 'boolean') return mockError('Choose on or off.', 422);
    return mockResponse(() => {
      this.store.updateCustomer(id, { marketingOptIn: optIn });
      return this.detail(id);
    });
  }

  addNote(id: string, text: string): Observable<CustomerDetail> {
    const denied = mockForbidden(this.access, 'customers.write');
    if (denied) return denied;
    if (!this.store.customer(id)) return mockError('This customer no longer exists.', 404);
    const invalid = validateNote(text);
    if (invalid) return mockError(invalid, 422);
    return mockResponse(() => {
      this.store.addCustomerNote(id, text.trim(), this.auth.user()?.name ?? null);
      return this.detail(id);
    });
  }

  deleteNote(id: string, noteId: string): Observable<CustomerDetail> {
    const denied = mockForbidden(this.access, 'customers.write');
    if (denied) return denied;
    if (!this.store.customer(id)) return mockError('This customer no longer exists.', 404);
    if (!this.store.customerNotes(id).some((n) => n.id === noteId)) return mockError('This note no longer exists.', 404);
    return mockResponse(() => {
      this.store.removeCustomerNote(id, noteId);
      return this.detail(id);
    });
  }

  addTag(id: string, tag: string): Observable<CustomerDetail> {
    const denied = mockForbidden(this.access, 'customers.write');
    if (denied) return denied;
    const customer = this.store.customer(id);
    if (!customer) return mockError('This customer no longer exists.', 404);
    const invalid = validateTag(tag);
    if (invalid) return mockError(invalid, 422);
    const name = normalizeTag(tag);
    const tags = customer.tags ?? [];
    if (!tags.includes(name) && tags.length >= CUSTOMER_LIMITS.tagsPerCustomer)
      return mockError(`A customer can have at most ${CUSTOMER_LIMITS.tagsPerCustomer} tags.`, 422);
    return mockResponse(() => {
      if (!tags.includes(name)) this.store.updateCustomer(id, { tags: [...tags, name] });
      return this.detail(id);
    });
  }

  removeTag(id: string, tag: string): Observable<CustomerDetail> {
    const denied = mockForbidden(this.access, 'customers.write');
    if (denied) return denied;
    const customer = this.store.customer(id);
    if (!customer) return mockError('This customer no longer exists.', 404);
    return mockResponse(() => {
      this.store.updateCustomer(id, { tags: (customer.tags ?? []).filter((t) => t !== normalizeTag(tag)) });
      return this.detail(id);
    });
  }

  addTagMany(input: AddTagManyInput): Observable<CustomerBulkResult> {
    const denied = mockForbidden(this.access, 'customers.write');
    if (denied) return denied;
    const invalid = validateTag(input.tag);
    if (invalid) return mockError(invalid, 422);
    const name = normalizeTag(input.tag);
    return mockResponse(() => {
      const result: CustomerBulkResult = { done: [], skipped: [] };
      for (const id of new Set(input.ids)) {
        const customer = this.store.customer(id);
        if (!customer) {
          result.skipped.push({ id, reason: 'This customer no longer exists.' });
          continue;
        }
        const tags = customer.tags ?? [];
        if (!tags.includes(name)) {
          if (tags.length >= CUSTOMER_LIMITS.tagsPerCustomer) {
            result.skipped.push({ id, reason: `${customer.name} already has ${CUSTOMER_LIMITS.tagsPerCustomer} tags.` });
            continue;
          }
          this.store.updateCustomer(id, { tags: [...tags, name] });
        }
        result.done.push(id);
      }
      return result;
    });
  }

  // ── Internal ───────────────────────────────────────────────────────────

  /** Totals per customer, derived in a single pass over the current orders. */
  private totals(): Map<string, Totals> {
    const out = new Map<string, Totals>();
    for (const o of this.store.current().orders) {
      let t = out.get(o.customerId);
      if (!t) out.set(o.customerId, (t = { orders: 0, paidOrders: 0, totalSpent: 0, firstOrderAt: null, lastOrderAt: null }));
      t.orders++;
      if (isRevenueOrder(o)) {
        t.paidOrders++;
        t.totalSpent += o.total - refundedOf(o);
      }
      if (!t.firstOrderAt || o.createdAt < t.firstOrderAt) t.firstOrderAt = o.createdAt;
      if (!t.lastOrderAt || o.createdAt > t.lastOrderAt) t.lastOrderAt = o.createdAt;
    }
    return out;
  }

  /** One row per customer with their segments, and the minimum spend to be VIP. */
  private rows(): { rows: CustomerSummary[]; vipThreshold: number } {
    const totals = this.totals();
    const now = Date.now();
    const spent = [...totals.values()].map((t) => t.totalSpent).filter((s) => s > 0).sort((a, b) => b - a);
    const vipThreshold = spent.length ? spent[Math.max(1, Math.ceil(spent.length * CUSTOMER_RULES.vipShare)) - 1] : 0;
    const rows = this.store.current().customers.map((c): CustomerSummary => {
      const t = totals.get(c.id);
      return {
        id: c.id,
        name: c.name,
        email: c.email,
        country: c.country,
        createdAt: c.createdAt,
        marketingOptIn: c.marketingOptIn,
        tags: c.tags ?? [],
        segments: segmentsOf(c, t, vipThreshold, now),
        orders: t?.orders ?? 0,
        totalSpent: t?.totalSpent ?? 0,
        lastOrderAt: t?.lastOrderAt ?? null,
      };
    });
    return { rows, vipThreshold };
  }

  private detail(id: string): CustomerDetail {
    const customer = this.store.customer(id)!;
    const { rows } = this.rows();
    const row = rows.find((r) => r.id === id)!;
    const orders = [...this.store.ordersOfCustomer(id)].sort(
      (a, b) => b.createdAt.localeCompare(a.createdAt) || b.number - a.number,
    );
    const paidOrders = orders.filter(isRevenueOrder).length;
    return {
      id,
      name: customer.name,
      email: customer.email,
      country: customer.country,
      createdAt: customer.createdAt,
      marketingOptIn: customer.marketingOptIn,
      tags: customer.tags ?? [],
      segments: row.segments,
      stats: {
        orders: row.orders,
        totalSpent: row.totalSpent,
        averageOrder: paidOrders ? Math.round(row.totalSpent / paidOrders) : 0,
        lastOrderAt: row.lastOrderAt,
      },
      orders: orders.map((o) => ({
        id: o.id,
        number: o.number,
        createdAt: o.createdAt,
        status: o.status,
        paymentStatus: o.paymentStatus,
        total: o.total,
        refunded: refundedOf(o),
      })),
      address: orders.length ? shippingAddressFor(orders[0], customer) : null,
      notes: [...this.store.customerNotes(id)].reverse(),
    };
  }
}

const regionName = (code: string): string => regions.of(code) ?? code;

function segmentsOf(c: Customer, t: Totals | undefined, vipThreshold: number, now: number): CustomerSegmentTag[] {
  const out: CustomerSegmentTag[] = [];
  const R = CUSTOMER_RULES;
  if (t?.firstOrderAt && now - Date.parse(t.firstOrderAt) < R.newDays * DAY) out.push('new');
  if (t && t.orders >= R.returningOrders) out.push('returning');
  if (t && t.totalSpent > 0 && t.totalSpent >= vipThreshold) out.push('vip');
  if (t?.lastOrderAt && t.orders >= R.atRiskMinOrders && now - Date.parse(t.lastOrderAt) >= R.atRiskDays * DAY) out.push('at_risk');
  if (c.marketingOptIn) out.push('subscribed');
  return out;
}

function filterRows(rows: CustomerSummary[], q: Omit<CustomerQuery, 'sort' | 'page' | 'pageSize'>): CustomerSummary[] {
  const term = q.search.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (q.tab === 'all' || r.segments.includes(q.tab)) &&
      (q.country === 'all' || r.country === q.country) &&
      (!term || r.name.toLowerCase().includes(term) || r.email.toLowerCase().includes(term)),
  );
}

function sortRows(list: CustomerSummary[], { sort }: Pick<CustomerQuery, 'sort'>): CustomerSummary[] {
  const dir = sort.direction === 'asc' ? 1 : -1;
  const compare = (a: CustomerSummary, b: CustomerSummary, field: CustomerSortField): number => {
    switch (field) {
      case 'name':
        return a.name.localeCompare(b.name);
      case 'orders':
        return a.orders - b.orders;
      case 'spent':
        return a.totalSpent - b.totalSpent;
      case 'lastOrder':
        // Those with no orders count as "older than everyone".
        return (a.lastOrderAt ?? '').localeCompare(b.lastOrderAt ?? '');
      case 'since':
        return a.createdAt.localeCompare(b.createdAt);
    }
  };
  // On equal value the name decides (then the id), so the row order is stable.
  return [...list].sort(
    (a, b) => compare(a, b, sort.field) * dir || a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
  );
}
