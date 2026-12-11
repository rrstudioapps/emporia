import {
  CUSTOMER_COUNT,
  ORDER_COUNT,
  customerSpend,
  dailyRevenue,
  generateStoreData,
  isCommittedOrder,
  isRevenueOrder,
  lowStockVariants,
  monthlyRevenue,
  unitsSoldByProduct,
} from './store-data';

import { LOW_STOCK_THRESHOLD } from '../store/store.models';
// Fixed instant: with the same "now" the generation is identical.
const NOW = Date.UTC(2026, 10, 15, 12, 0, 0);
const data = generateStoreData(NOW);

describe('store-data', () => {
  it('is deterministic: two generations are equal', () => {
    expect(JSON.stringify(generateStoreData(NOW))).toBe(JSON.stringify(data));
  });

  it('products: variant SKU with separator and short description', () => {
    for (const p of data.products) {
      expect(p.description?.length).toBeGreaterThan(20);
      expect(p.description?.length).toBeLessThan(200);
      // Without options the single variant has the product SKU; with options the SKU carries the suffix.
      for (const v of p.variants) {
        expect(v.sku).toMatch(Object.keys(v.options).length ? /^[A-Z]{3}-\d{3}-[A-Z0-9]+(-[A-Z0-9]+)*$/ : /^[A-Z]{3}-\d{3}$/);
        if (!Object.keys(v.options).length) expect(v.sku).toBe(p.sku);
      }
    }
    expect(data.products.some((p) => p.variants.length === 1 && p.variants[0].title === 'Default')).toBe(true);
    const shoe = data.products.find((p) => p.sku.startsWith('FTW') && p.variants.length > 1);
    expect(shoe?.variants[0].sku).toMatch(/-\d+-[A-Z]+$/);
  });

  it('has the expected quantities', () => {
    expect(data.products).toHaveLength(120);
    expect(new Set(data.products.map((p) => p.name)).size).toBe(120);
    expect(new Set(data.products.map((p) => p.category)).size).toBeGreaterThanOrEqual(6);
    expect(data.customers).toHaveLength(CUSTOMER_COUNT);
    expect(data.orders).toHaveLength(ORDER_COUNT);
    expect(data.discounts.length).toBeGreaterThanOrEqual(10);
    expect(new Set(data.products.flatMap((p) => p.variants.map((v) => v.sku))).size).toBe(
      data.products.reduce((n, p) => n + p.variants.length, 0),
    );
  });

  it('orders: total = subtotal - discount + shipping + tax, consistent lines', () => {
    const products = new Map(data.products.map((p) => [p.id, p]));
    for (const o of data.orders) {
      expect(o.total).toBe(o.subtotal - o.discount + o.shipping + o.tax);
      expect(o.subtotal).toBe(o.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0));
      expect(o.items.length).toBeGreaterThan(0);
      for (const it of o.items) {
        const product = products.get(it.productId)!;
        expect(product.variants.some((v) => v.sku === it.variantSku)).toBe(true);
      }
    }
  });

  it('orders: numbering from #1001, history and an 18-month window up to today', () => {
    expect(data.orders[0].number).toBe(1001);
    data.orders.forEach((o, i) => {
      expect(o.number).toBe(1001 + i);
      if (i) expect(o.createdAt >= data.orders[i - 1].createdAt).toBe(true);
    });
    const first = Date.parse(data.orders[0].createdAt);
    const last = Date.parse(data.orders.at(-1)!.createdAt);
    expect(last).toBeLessThanOrEqual(NOW);
    expect(NOW - first).toBeGreaterThan(17 * 30 * 86_400_000);
    expect(NOW - first).toBeLessThan(19 * 31 * 86_400_000);
  });

  it('orders: a customer does not order before signing up', () => {
    const customers = new Map(data.customers.map((c) => [c.id, c]));
    for (const o of data.orders) expect(customers.get(o.customerId)!.createdAt <= o.createdAt).toBe(true);
  });

  it('monthly revenue = sum of paid or fulfilled orders', () => {
    const months = monthlyRevenue(data);
    for (const m of months) {
      const orders = data.orders.filter((o) => o.createdAt.startsWith(m.month));
      const paid = orders.filter((o) => o.status === 'paid' || o.status === 'fulfilled');
      expect(m.revenue).toBe(paid.reduce((s, o) => s + o.total, 0));
      expect(m.orders).toBe(orders.length);
      expect(m.paidOrders).toBe(paid.length);
      expect(m.averageOrderValue).toBe(m.paidOrders ? Math.round(m.revenue / m.paidOrders) : 0);
    }
    expect(months.reduce((s, m) => s + m.orders, 0)).toBe(ORDER_COUNT);
  });

  it('daily revenue adds up to the monthly revenue', () => {
    const daily = dailyRevenue(data);
    expect(daily.reduce((s, d) => s + d.revenue, 0)).toBe(monthlyRevenue(data).reduce((s, m) => s + m.revenue, 0));
    expect(daily.reduce((s, d) => s + d.orders, 0)).toBe(data.orders.filter(isRevenueOrder).length);
  });

  it('has seasonality (peak in November/December) and growth', () => {
    const months = monthlyRevenue(data);
    const full = months.slice(1, -1); // first and last months are partial
    const best = full.reduce((a, b) => (b.revenue > a.revenue ? b : a));
    expect(['-11', '-12'].some((m) => best.month.endsWith(m))).toBe(true);
    const half = Math.floor(full.length / 2);
    const sum = (rows: typeof full) => rows.reduce((s, m) => s + m.orders, 0);
    expect(sum(full.slice(half))).toBeGreaterThan(sum(full.slice(0, half)));
  });

  it('customer total spent = sum of their paid or fulfilled orders', () => {
    const spend = customerSpend(data);
    for (const c of data.customers) {
      const mine = data.orders.filter((o) => o.customerId === c.id);
      expect(spend.get(c.id)!.orders).toBe(mine.length);
      expect(spend.get(c.id)!.totalSpent).toBe(mine.filter(isRevenueOrder).reduce((s, o) => s + o.total, 0));
    }
    const all = [...spend.values()].reduce((s, r) => s + r.totalSpent, 0);
    expect(all).toBe(data.orders.filter(isRevenueOrder).reduce((s, o) => s + o.total, 0));
  });

  it('stock: never negative, consistent with the orders, with a few low-stock products', () => {
    const committed = new Map<string, number>();
    for (const o of data.orders.filter(isCommittedOrder)) {
      for (const it of o.items) committed.set(it.variantSku, (committed.get(it.variantSku) ?? 0) + it.quantity);
    }
    for (const p of data.products) {
      for (const v of p.variants) {
        expect(v.stock).toBeGreaterThanOrEqual(0);
        expect(v.stock).toBe(v.initialStock - (committed.get(v.sku) ?? 0));
      }
    }
    expect(lowStockVariants(data).length).toBeGreaterThan(0);
  });

  it('incoming: only on some variants of active, nearly sold-out products, with a future date', () => {
    const incoming = data.products.flatMap((p) => p.variants.filter((v) => v.incoming).map((v) => ({ p, v })));
    expect(incoming.length).toBeGreaterThan(0);
    for (const { p, v } of incoming) {
      expect(p.status).toBe('active');
      expect(v.stock).toBeLessThanOrEqual(LOW_STOCK_THRESHOLD);
      expect(v.incoming!.quantity).toBeGreaterThan(0);
      expect(new Date(v.incoming!.expectedAt).getTime()).toBeGreaterThan(new Date(data.generatedAt).getTime());
    }
  });

  it('units sold: only paid or fulfilled orders count', () => {
    const units = unitsSoldByProduct(data);
    const total = data.orders.filter(isRevenueOrder).flatMap((o) => o.items).reduce((s, i) => s + i.quantity, 0);
    expect([...units.values()].reduce((s, n) => s + n, 0)).toBe(total);
    expect(data.products.filter((p) => p.status === 'draft').every((p) => !units.has(p.id))).toBe(true);
  });

  it('discounts: usage comes from the orders and does not exceed the limit', () => {
    for (const d of data.discounts) {
      const used = data.orders.filter((o) => o.discountCode === d.code).length;
      expect(d.usageCount).toBe(used);
      if (d.usageLimit !== null) expect(d.usageLimit).toBeGreaterThanOrEqual(used);
      if (d.type === 'free_shipping') expect(data.orders.filter((o) => o.discountCode === d.code).every((o) => o.shipping === 0)).toBe(true);
    }
    expect(data.discounts.map((d) => d.status)).toEqual(expect.arrayContaining(['active', 'expired', 'scheduled', 'disabled']));
  });

  it('discounts: orders respect the code conditions (minimum, categories, once per customer)', () => {
    const conditioned = data.discounts.filter((d) => d.minSubtotal || d.minQuantity || d.appliesTo || d.oncePerCustomer);
    expect(conditioned.length).toBeGreaterThanOrEqual(6);
    for (const d of conditioned) {
      const orders = data.orders.filter((o) => o.discountCode === d.code);
      if (d.minSubtotal) expect(orders.every((o) => o.subtotal >= d.minSubtotal!)).toBe(true);
      if (d.minQuantity) expect(orders.every((o) => o.items.reduce((n, it) => n + it.quantity, 0) >= d.minQuantity!)).toBe(true);
      if (d.appliesTo?.kind === 'categories') {
        const cats = d.appliesTo.categories!;
        const category = (id: string) => data.products.find((p) => p.id === id)!.category;
        expect(orders.every((o) => o.items.some((it) => cats.includes(category(it.productId))))).toBe(true);
      }
      if (d.oncePerCustomer) expect(new Set(orders.map((o) => o.customerId)).size).toBe(orders.length);
    }
  });

  it('no real data: all emails are on .test domains and are unique', () => {
    expect(data.customers.every((c) => /^[a-z.0-9]+@[a-z]+\.test$/.test(c.email))).toBe(true);
    expect(new Set(data.customers.map((c) => c.email)).size).toBe(CUSTOMER_COUNT);
  });

  it('prices and amounts are integers in cents', () => {
    for (const p of data.products) {
      expect(Number.isInteger(p.price) && Number.isInteger(p.cost)).toBe(true);
      expect(p.cost).toBeLessThan(p.price);
      if (p.compareAtPrice !== undefined) expect(p.compareAtPrice).toBeGreaterThan(p.price);
    }
    for (const o of data.orders) expect([o.subtotal, o.discount, o.shipping, o.tax, o.total].every(Number.isInteger)).toBe(true);
  });
});
