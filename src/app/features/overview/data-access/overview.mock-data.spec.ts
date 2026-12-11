import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { dailyRevenue, generateStoreData, isRevenueOrder, refundedOf } from '../../../core/mock/store-data';
import { StoreState } from '../../../core/mock/store-state';
import { useInstantMocks } from '../../../../testing/mock-latency';
import { signInForTest } from '../../../../testing/session';
import { MockOverviewApi } from './overview.api.mock';
import { buildOverview } from './overview.mock-data';
import { KpiId, OVERVIEW_PERIODS, OverviewData } from './overview.models';

const NOW = Date.parse('2026-11-15T12:00:00Z');
const DAY = 86_400_000;
const data = generateStoreData(NOW);
const kpi = (o: OverviewData, id: KpiId) => o.kpis.find((k) => k.id === id)!;

describe('buildOverview', () => {
  it('revenue and orders match the daily revenue of the shared state, for every period', () => {
    const daily = dailyRevenue(data);
    for (const { value, days } of OVERVIEW_PERIODS) {
      const o = buildOverview(data, value);
      const last = daily.slice(-days);
      expect(o.to).toBe('2026-11-15');
      expect(kpi(o, 'revenue').value).toBe(last.reduce((s, d) => s + d.revenue, 0));
      expect(kpi(o, 'orders').value).toBe(last.reduce((s, d) => s + d.orders, 0));
      expect(kpi(o, 'averageOrderValue').value).toBe(Math.round(kpi(o, 'revenue').value / kpi(o, 'orders').value));
    }
  });

  it('compares with the previous period of the same length', () => {
    const daily = dailyRevenue(data);
    const o = buildOverview(data, '30d');
    const previous = daily.slice(-60, -30).reduce((s, d) => s + d.revenue, 0);
    const revenue = kpi(o, 'revenue');
    expect(revenue.previous).toBe(previous);
    expect(revenue.delta).toBeCloseTo(((revenue.value - previous) / previous) * 100, 6);
    expect(o.revenueSeries).toHaveLength(30);
    expect(o.revenueSeries.reduce((s, p) => s + p.previousRevenue, 0)).toBe(previous);
    expect(o.revenueSeries.reduce((s, p) => s + p.revenue, 0)).toBe(revenue.value);
  });

  it('uses days up to 30 days and weeks beyond, covering the whole period', () => {
    expect(buildOverview(data, '7d').revenueSeries).toHaveLength(7);
    for (const [period, days] of [['90d', 90], ['12m', 365]] as const) {
      const o = buildOverview(data, period);
      expect(o.granularity).toBe('week');
      expect(o.revenueSeries).toHaveLength(Math.ceil(days / 7));
      expect(o.revenueSeries.reduce((s, p) => s + p.revenue, 0)).toBe(kpi(o, 'revenue').value);
    }
  });

  it('splits revenue by channel without losing any and keeps categories and top products within it', () => {
    const o = buildOverview(data, '90d');
    const revenue = kpi(o, 'revenue').value;
    expect(o.channels.reduce((s, c) => s + c.revenue, 0)).toBe(revenue);
    expect(o.channels.reduce((s, c) => s + c.orders, 0)).toBe(kpi(o, 'orders').value);
    // Line sales: without shipping and tax, hence less than revenue.
    const items = o.categories.reduce((s, c) => s + c.revenue, 0);
    expect(items).toBeGreaterThan(0);
    expect(items).toBeLessThanOrEqual(revenue + o.categories.length);
    expect(o.topProducts.length).toBe(5);
    expect([...o.topProducts].sort((a, b) => b.revenue - a.revenue)).toEqual(o.topProducts);
  });

  it('top products count the units of paid and fulfilled orders in the period', () => {
    const o = buildOverview(data, '30d');
    const start = Date.parse('2026-11-15T00:00:00Z') + DAY - 30 * DAY;
    const top = o.topProducts[0];
    const units = data.orders
      .filter((x) => isRevenueOrder(x) && Date.parse(x.createdAt) >= start)
      .flatMap((x) => x.items)
      .filter((i) => i.productId === top.productId)
      .reduce((s, i) => s + i.quantity, 0);
    expect(top.units).toBe(units);
    expect(top.exists).toBe(true);
  });

  it('refunds add up the money returned on the orders of the period', () => {
    const o = buildOverview(data, '12m');
    const start = Date.parse('2026-11-15T00:00:00Z') + DAY - 365 * DAY;
    const expected = data.orders.filter((x) => Date.parse(x.createdAt) >= start).reduce((s, x) => s + refundedOf(x), 0);
    expect(kpi(o, 'refunds').value).toBe(expected);
    expect(expected).toBeGreaterThan(0);
  });

  it('returning customer rate is between 0 and 100 and grows with a longer history', () => {
    const rates = OVERVIEW_PERIODS.map((p) => kpi(buildOverview(data, p.value), 'returningRate').value);
    for (const r of rates) {
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThanOrEqual(100);
    }
    expect(rates[0]).toBeGreaterThan(rates[3]); // 7 days: almost everyone has already bought before; 12 months: many are new
  });

  it('lists the paid orders not yet fulfilled, newest first, as the Unfulfilled tab does', () => {
    const o = buildOverview(data, '30d');
    const paid = data.orders.filter((x) => x.status === 'paid');
    expect(o.toShip.total).toBe(paid.length);
    expect(o.toShip.orders).toHaveLength(Math.min(5, paid.length));
    const times = o.toShip.orders.map((x) => Date.parse(x.createdAt));
    expect([...times].sort((a, b) => b - a)).toEqual(times);
  });

  it('low stock follows the threshold and lists the scarcest variants first', () => {
    const o = buildOverview(data, '30d', 5);
    const all = data.products.filter((p) => p.status === 'active').flatMap((p) => p.variants).filter((v) => v.stock <= 5);
    expect(o.lowStock.total).toBe(all.length);
    const q = o.lowStock.items.map((i) => i.quantity);
    expect([...q].sort((a, b) => a - b)).toEqual(q);
    expect(buildOverview(data, '30d', 0).lowStock.total).toBeLessThanOrEqual(all.length);
  });

  it('top discount codes are the most used in the period', () => {
    const o = buildOverview(data, '90d');
    const counts = new Map<string, number>();
    const start = Date.parse('2026-11-15T00:00:00Z') + DAY - 90 * DAY;
    for (const x of data.orders) {
      if (isRevenueOrder(x) && x.discountCode && Date.parse(x.createdAt) >= start) counts.set(x.discountCode, (counts.get(x.discountCode) ?? 0) + 1);
    }
    expect(o.topDiscounts.length).toBeGreaterThan(0);
    expect(o.topDiscounts[0].orders).toBe(Math.max(...counts.values()));
    expect(o.topDiscounts.every((d) => d.orders === counts.get(d.code))).toBe(true);
  });
});

describe('MockOverviewApi (shared state)', () => {
  useInstantMocks();
  let state: StoreState;
  let api: MockOverviewApi;

  beforeEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [signInForTest('owner'), MockOverviewApi] });
    state = TestBed.inject(StoreState);
    api = TestBed.inject(MockOverviewApi);
  });
  afterEach(() => localStorage.clear());

  /** A paid order from today or the last few days: falls within every period. */
  const recentPaid = () => {
    const limit = Date.parse(state.current().generatedAt) - 5 * DAY;
    return state.current().orders.filter((o) => o.status === 'paid' && Date.parse(o.createdAt) >= limit).at(-1)!;
  };

  it('a refund lowers revenue, raises refunds and keeps the delta consistent', async () => {
    const before = await firstValueFrom(api.getOverview('7d'));
    const order = recentPaid();
    const amount = Math.round(order.total / 2);
    state.applyOrderChange(order.id, {
      status: 'paid',
      paymentStatus: 'paid',
      refunded: amount,
      event: { type: 'refunded', message: 'x', restocked: false },
      restock: false,
    });
    const after = await firstValueFrom(api.getOverview('7d'));
    expect(kpi(after, 'revenue').value).toBe(kpi(before, 'revenue').value - amount);
    expect(kpi(after, 'refunds').value).toBe(kpi(before, 'refunds').value + amount);
    expect(kpi(after, 'orders').value).toBe(kpi(before, 'orders').value);
    expect(kpi(after, 'revenue').delta).toBeLessThan(kpi(before, 'revenue').delta);
  });

  it('a cancellation removes the order from the orders to ship and from the revenue', async () => {
    const before = await firstValueFrom(api.getOverview('30d'));
    const order = recentPaid();
    state.applyOrderChange(order.id, {
      status: 'cancelled',
      paymentStatus: 'refunded',
      refunded: order.total,
      event: { type: 'cancelled', message: 'x' },
      restock: 'all',
    });
    const after = await firstValueFrom(api.getOverview('30d'));
    expect(after.toShip.total).toBe(before.toShip.total - 1);
    expect(kpi(after, 'orders').value).toBe(kpi(before, 'orders').value - 1);
    expect(kpi(after, 'revenue').value).toBe(kpi(before, 'revenue').value - order.total);
  });
});
