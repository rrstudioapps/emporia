import { SalesChannel } from '../../../core/store/store.models';

/** Period shown: the last N days, today included. */
export type OverviewPeriod = '7d' | '30d' | '90d' | '12m';

export const OVERVIEW_PERIODS: readonly { value: OverviewPeriod; label: string; days: number; long: string }[] = [
  { value: '7d', label: '7D', days: 7, long: 'last 7 days' },
  { value: '30d', label: '30D', days: 30, long: 'last 30 days' },
  { value: '90d', label: '90D', days: 90, long: 'last 90 days' },
  { value: '12m', label: '12M', days: 365, long: 'last 12 months' },
];

export const DEFAULT_OVERVIEW_PERIOD: OverviewPeriod = '30d';

export function isOverviewPeriod(value: unknown): value is OverviewPeriod {
  return OVERVIEW_PERIODS.some((p) => p.value === value);
}

export type KpiId = 'revenue' | 'orders' | 'averageOrderValue' | 'returningRate' | 'refunds';

export interface Kpi {
  id: KpiId;
  /** Cents for revenue, averageOrderValue and refunds; a number for orders; percentage (0-100) for returningRate. */
  value: number;
  /** The same value in the previous period of equal length. */
  previous: number;
  /** Change in % against the previous period; in percentage points for `returningRate`. 0 if there is nothing to compare. */
  delta: number;
  /** Trend per day or week, for the thumbnail in the card. */
  spark: number[];
}

/** A point of the revenue chart: a day (7d, 30d) or a week (90d, 12m). */
export interface RevenuePoint {
  /** First day of the point, YYYY-MM-DD. */
  date: string;
  /** Net revenue in cents. */
  revenue: number;
  /** Revenue of the matching point in the previous period. */
  previousRevenue: number;
  orders: number;
}

export interface ChannelRevenue {
  channel: SalesChannel;
  revenue: number;
  orders: number;
}

export interface CategoryRevenue {
  category: string;
  /** Product sales, net of discounts and refunds (without shipping and tax), in cents. */
  revenue: number;
}

export interface TopProduct {
  productId: string;
  name: string;
  category: string;
  units: number;
  /** Like `CategoryRevenue.revenue`. */
  revenue: number;
  /** false if the product was deleted (it remains in orders but no longer has a page). */
  exists: boolean;
}

export interface ShipOrder {
  id: string;
  number: number;
  createdAt: string;
  customerName: string;
  total: number;
  items: number;
}

export interface LowStockItem {
  sku: string;
  productId: string;
  productName: string;
  variantTitle: string;
  quantity: number;
}

export interface TopDiscount {
  code: string;
  /** Orders of the period that used it. */
  orders: number;
  /** Discount granted in those orders, in cents. */
  discountTotal: number;
}

export interface OverviewData {
  period: OverviewPeriod;
  /** First day of the period (YYYY-MM-DD) and last, today included. */
  from: string;
  to: string;
  granularity: 'day' | 'week';
  kpis: Kpi[];
  revenueSeries: RevenuePoint[];
  channels: ChannelRevenue[];
  categories: CategoryRevenue[];
  topProducts: TopProduct[];
  /** Paid and not yet fulfilled orders: the most recent ones, and how many there are in total. */
  toShip: { total: number; orders: ShipOrder[] };
  /** Variants at or below the threshold: the lowest ones, and how many there are in total. */
  lowStock: { total: number; threshold: number; items: LowStockItem[] };
  topDiscounts: TopDiscount[];
}
