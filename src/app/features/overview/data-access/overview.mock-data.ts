import { isRevenueOrder, refundedOf } from '../../../core/mock/store-data';
import { LOW_STOCK_THRESHOLD, Order, Product, SalesChannel, StoreData } from '../../../core/store/store.models';
import {
  CategoryRevenue,
  ChannelRevenue,
  Kpi,
  KpiId,
  LowStockItem,
  OVERVIEW_PERIODS,
  OverviewData,
  OverviewPeriod,
  RevenuePoint,
  ShipOrder,
  TopDiscount,
  TopProduct,
} from './overview.models';

const DAY = 86_400_000;
const CHANNELS: SalesChannel[] = ['online_store', 'marketplace', 'social', 'pos'];
const TOP_LIST = 5;

const dayStart = (ms: number) => ms - (ms % DAY);
const dateKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Takings of an order that generates revenue, net of refunds. */
const netRevenue = (o: Order) => o.total - refundedOf(o);

/** Figures for a time interval [from, to), computed on the already filtered orders. */
interface WindowStats {
  revenue: number;
  orders: number;
  averageOrderValue: number;
  returningRate: number;
  refunds: number;
}

/**
 * Store overview, computed on the current data (the generated data plus the demo's edits:
 * a refund or a cancellation changes revenue, refunds and stock here as in the other pages).
 *
 * "Today" is the instant the data was generated. The period covers the last N days, today included;
 * the previous one is the interval of equal length right before it. Revenue = paid or fulfilled orders, net
 * of refunds (like Orders and Customers); Refunds = what was returned on the period's orders,
 * of any status. "Returning" customer = already has a paid or fulfilled order before the start of the period.
 *
 * @param productOf how to find a product even if it was deleted (it remains in past orders)
 */
export function buildOverview(
  data: StoreData,
  period: OverviewPeriod,
  threshold: number = LOW_STOCK_THRESHOLD,
  productOf: (id: string) => Product | undefined = (id) => data.products.find((p) => p.id === id),
): OverviewData {
  const days = OVERVIEW_PERIODS.find((p) => p.value === period)!.days;
  const end = dayStart(Date.parse(data.generatedAt)) + DAY; // exclusive
  const start = end - days * DAY;
  const previousStart = start - days * DAY;

  const stamped = data.orders.map((o) => ({ o, t: Date.parse(o.createdAt) }));
  const revenueOrders = stamped.filter((x) => isRevenueOrder(x.o));

  // First paid or fulfilled order of each customer, to tell returning buyers from first-time ones.
  const firstOrder = new Map<string, number>();
  for (const { o, t } of revenueOrders) {
    const known = firstOrder.get(o.customerId);
    if (known === undefined || t < known) firstOrder.set(o.customerId, t);
  }

  const statsOf = (from: number, to: number): WindowStats => {
    let revenue = 0;
    let orders = 0;
    let refunds = 0;
    const buyers = new Set<string>();
    for (const { o, t } of stamped) {
      if (t < from || t >= to) continue;
      refunds += refundedOf(o);
      if (!isRevenueOrder(o)) continue;
      revenue += netRevenue(o);
      orders++;
      buyers.add(o.customerId);
    }
    let returning = 0;
    for (const id of buyers) if (firstOrder.get(id)! < from) returning++;
    return {
      revenue,
      orders,
      averageOrderValue: orders ? Math.round(revenue / orders) : 0,
      returningRate: buyers.size ? (returning / buyers.size) * 100 : 0,
      refunds,
    };
  };

  // One point per day up to 30 days, per week beyond (the last week may be partial).
  const granularity = days <= 30 ? 'day' : 'week';
  const step = granularity === 'day' ? DAY : 7 * DAY;
  const buckets = Math.ceil(days / (step / DAY));
  const bucketRange = (base: number, i: number): [number, number] => [base + i * step, Math.min(base + (i + 1) * step, base + days * DAY)];
  const current = Array.from({ length: buckets }, (_, i) => statsOf(...bucketRange(start, i)));
  const previousBuckets = Array.from({ length: buckets }, (_, i) => statsOf(...bucketRange(previousStart, i)));

  const revenueSeries: RevenuePoint[] = current.map((s, i) => ({
    date: dateKey(start + i * step),
    revenue: s.revenue,
    previousRevenue: previousBuckets[i].revenue,
    orders: s.orders,
  }));

  const now = statsOf(start, end);
  const before = statsOf(previousStart, start);
  const kpi = (id: KpiId, key: keyof WindowStats): Kpi => {
    const value = now[key];
    const previous = before[key];
    const delta =
      id === 'returningRate' ? value - previous : previous ? ((value - previous) / previous) * 100 : value ? 100 : 0;
    return { id, value, previous, delta, spark: current.map((s) => s[key]) };
  };
  const kpis = [
    kpi('revenue', 'revenue'),
    kpi('orders', 'orders'),
    kpi('averageOrderValue', 'averageOrderValue'),
    kpi('returningRate', 'returningRate'),
    kpi('refunds', 'refunds'),
  ];

  // Orders that generate revenue in the period, by channel, category, products and codes.
  const inPeriod = revenueOrders.filter((x) => x.t >= start && x.t < end).map((x) => x.o);

  const byChannel = new Map<SalesChannel, ChannelRevenue>(CHANNELS.map((c) => [c, { channel: c, revenue: 0, orders: 0 }]));
  const categoryRevenue = new Map<string, number>();
  const products = new Map<string, { units: number; revenue: number }>();
  const discounts = new Map<string, TopDiscount>();
  for (const o of inPeriod) {
    const ch = byChannel.get(o.channel)!;
    ch.revenue += netRevenue(o);
    ch.orders++;
    if (o.discountCode) {
      const d = discounts.get(o.discountCode) ?? { code: o.discountCode, orders: 0, discountTotal: 0 };
      d.orders++;
      d.discountTotal += o.discount;
      discounts.set(o.discountCode, d);
    }
    // Line sales: list price minus the order's share of discount and refund.
    const keep = (o.subtotal ? (o.subtotal - o.discount) / o.subtotal : 1) * (o.total ? netRevenue(o) / o.total : 1);
    for (const it of o.items) {
      const value = it.quantity * it.unitPrice * keep;
      const p = products.get(it.productId) ?? { units: 0, revenue: 0 };
      p.units += it.quantity;
      p.revenue += value;
      products.set(it.productId, p);
      const category = productOf(it.productId)?.category ?? 'Other';
      categoryRevenue.set(category, (categoryRevenue.get(category) ?? 0) + value);
    }
  }

  const categories: CategoryRevenue[] = [...categoryRevenue]
    .map(([category, revenue]) => ({ category, revenue: Math.round(revenue) }))
    .sort((a, b) => b.revenue - a.revenue || a.category.localeCompare(b.category));

  const topProducts: TopProduct[] = [...products]
    .map(([productId, p]) => {
      const product = productOf(productId);
      return {
        productId,
        name: product?.name ?? 'Deleted product',
        category: product?.category ?? 'Other',
        units: p.units,
        revenue: Math.round(p.revenue),
        exists: !!data.products.some((x) => x.id === productId),
      };
    })
    .sort((a, b) => b.revenue - a.revenue || a.productId.localeCompare(b.productId))
    .slice(0, TOP_LIST);

  const customerName = new Map(data.customers.map((c) => [c.id, c.name]));
  const unfulfilled = stamped.filter((x) => x.o.status === 'paid').sort((a, b) => b.t - a.t || b.o.number - a.o.number);
  const toShip: ShipOrder[] = unfulfilled.slice(0, TOP_LIST).map(({ o }) => ({
    id: o.id,
    number: o.number,
    createdAt: o.createdAt,
    customerName: customerName.get(o.customerId) ?? 'Unknown customer',
    total: o.total,
    items: o.items.reduce((sum, it) => sum + it.quantity, 0),
  }));

  const low = data.products
    .filter((p) => p.status === 'active')
    .flatMap((product) => product.variants.filter((v) => v.stock <= threshold).map((variant) => ({ product, variant })))
    .sort((a, b) => a.variant.stock - b.variant.stock || a.product.name.localeCompare(b.product.name));
  const lowItems: LowStockItem[] = low.slice(0, TOP_LIST).map(({ product, variant }) => ({
    sku: variant.sku,
    productId: product.id,
    productName: product.name,
    variantTitle: variant.title,
    quantity: variant.stock,
  }));

  return {
    period,
    from: dateKey(start),
    to: dateKey(end - DAY),
    granularity,
    kpis,
    revenueSeries,
    channels: [...byChannel.values()].sort((a, b) => b.revenue - a.revenue),
    categories,
    topProducts,
    toShip: { total: unfulfilled.length, orders: toShip },
    lowStock: { total: low.length, threshold, items: lowItems },
    topDiscounts: [...discounts.values()]
      .sort((a, b) => b.orders - a.orders || b.discountTotal - a.discountTotal || a.code.localeCompare(b.code))
      .slice(0, TOP_LIST),
  };
}
