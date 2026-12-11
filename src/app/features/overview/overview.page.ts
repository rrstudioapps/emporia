import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { errorMessage } from '../../core/api/api-error';
import { Icon, IconName } from '../../shared/ui/icon';
import { DeltaUnit, KpiCard } from '../../shared/ui/kpi-card';
import { LoadError } from '../../shared/ui/load-error';
import { PageHeader } from '../../shared/ui/page-header';
import { SegmentOption, Segmented } from '../../shared/ui/segmented';
import { downloadCsv } from '../../shared/utils/csv';
import { fmt } from '../../shared/utils/format';
import { centsToInput, formatPrice } from '../../shared/utils/money';
import { CategoriesChart } from './components/categories-chart';
import { ChannelsChart } from './components/channels-chart';
import { RevenueChart } from './components/revenue-chart';
import { OverviewApi } from './data-access/overview.api';
import {
  DEFAULT_OVERVIEW_PERIOD,
  KpiId,
  OVERVIEW_PERIODS,
  OverviewData,
  OverviewPeriod,
  isOverviewPeriod,
} from './data-access/overview.models';

const KPI_META: Record<
  KpiId,
  { icon: IconName; label: string; format: (v: number) => string; positiveIsGood: boolean; deltaUnit: DeltaUnit }
> = {
  revenue: { icon: 'dollar-sign', label: 'Revenue', format: formatPrice, positiveIsGood: true, deltaUnit: 'percent' },
  orders: { icon: 'shopping-cart', label: 'Orders', format: fmt.number, positiveIsGood: true, deltaUnit: 'percent' },
  averageOrderValue: { icon: 'tag', label: 'Average order value', format: formatPrice, positiveIsGood: true, deltaUnit: 'percent' },
  returningRate: { icon: 'users', label: 'Returning customers', format: (v) => fmt.percent(v), positiveIsGood: true, deltaUnit: 'points' },
  refunds: { icon: 'trending-down', label: 'Refunds', format: formatPrice, positiveIsGood: false, deltaUnit: 'percent' },
};

@Component({
  selector: 'app-overview-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PageHeader,
    Segmented,
    Icon,
    KpiCard,
    LoadError,
    RouterLink,
    RevenueChart,
    ChannelsChart,
    CategoriesChart,
  ],
  template: `
    <app-page-header title="Overview" description="How your store is doing: sales, orders and what needs attention.">
      <app-segmented [options]="periods" [value]="period()" (valueChange)="setPeriod($event)" aria-label="Period" />
      <button type="button" class="btn-secondary" (click)="exportCsv()" [disabled]="!data()" aria-label="Export CSV">
        <app-icon name="download" [size]="16" />
        <span class="hidden sm:inline">Export</span>
      </button>
    </app-page-header>

    @if (overview.error(); as err) {
      <app-load-error class="mb-6 block" [message]="message(err)" (retry)="overview.reload()" />
    }

    <section class="grid gap-4 sm:grid-cols-2 sm:[&>:last-child]:col-span-2 xl:grid-cols-5 xl:[&>:last-child]:col-span-1" aria-label="Key metrics">
      @if (kpis(); as list) {
        @for (kpi of list; track kpi.id) {
          <app-kpi-card
            [label]="kpi.label"
            [value]="kpi.formatted"
            [delta]="kpi.delta"
            [caption]="caption()"
            [icon]="kpi.icon"
            [positiveIsGood]="kpi.positiveIsGood"
            [deltaUnit]="kpi.deltaUnit"
            [spark]="kpi.spark"
          />
        }
      } @else {
        @for (i of [1, 2, 3, 4, 5]; track i) {
          <div class="card h-[150px] animate-pulse bg-surface-2/50"></div>
        }
      }
    </section>

    <section class="mt-4 grid gap-4 xl:grid-cols-3">
      <div class="card min-w-0 xl:col-span-2">
        <div class="card-header">
          <div>
            <h2 class="card-title">Revenue over time</h2>
            <p class="text-xs text-muted">
              {{ data()?.granularity === 'week' ? 'Per week' : 'Per day' }}, net of refunds · dashed line is the previous period
            </p>
          </div>
        </div>
        <div class="p-4"><app-revenue-chart [data]="data()?.revenueSeries" [granularity]="data()?.granularity ?? 'day'" /></div>
      </div>

      <div class="card min-w-0">
        <div class="card-header">
          <div>
            <h2 class="card-title">Sales by channel</h2>
            <p class="text-xs text-muted">Share of revenue in the period</p>
          </div>
        </div>
        <div class="p-5"><app-channels-chart [data]="data()?.channels" /></div>
      </div>
    </section>

    <section class="mt-4 grid gap-4 xl:grid-cols-3">
      <div class="card min-w-0">
        <div class="card-header">
          <div>
            <h2 class="card-title">Revenue by category</h2>
            <p class="text-xs text-muted">Product sales after discounts and refunds</p>
          </div>
        </div>
        <div class="p-4"><app-categories-chart [data]="data()?.categories" /></div>
      </div>

      <div class="card min-w-0 xl:col-span-2">
        <div class="card-header">
          <div>
            <h2 class="card-title">Top products</h2>
            <p class="text-xs text-muted">Best sellers by sales in the period</p>
          </div>
          <a routerLink="/products" class="btn-ghost h-8 shrink-0">View all</a>
        </div>
        @if (data(); as d) {
          <ul class="divide-y divide-line" aria-label="Top products">
            @for (p of d.topProducts; track p.productId) {
              <li class="flex items-center gap-3 px-5 py-3 text-sm">
                <div class="min-w-0 flex-1">
                  @if (p.exists) {
                    <a [routerLink]="['/products', p.productId]" class="block truncate font-medium hover:text-accent">{{ p.name }}</a>
                  } @else {
                    <span class="block truncate font-medium">{{ p.name }}</span>
                  }
                  <p class="text-xs text-muted">{{ p.category }}</p>
                </div>
                <span class="tabular text-muted">{{ p.units }} {{ p.units === 1 ? 'unit' : 'units' }}</span>
                <span class="tabular w-24 text-right font-medium">{{ price(p.revenue) }}</span>
              </li>
            } @empty {
              <li class="px-5 py-10 text-center text-sm text-muted">No sales in this period.</li>
            }
          </ul>
        } @else {
          <div class="space-y-3 p-5">
            @for (i of [1, 2, 3, 4, 5]; track i) {
              <div class="h-10 animate-pulse rounded-md bg-surface-2"></div>
            }
          </div>
        }
      </div>
    </section>

    <section class="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
      <div class="card min-w-0">
        <div class="card-header">
          <div>
            <h2 class="card-title">Orders to ship</h2>
            <p class="text-xs text-muted">@if (data(); as d) {{{ d.toShip.total }} paid, not yet fulfilled} @else {Paid, not yet fulfilled}</p>
          </div>
          <a routerLink="/orders" [queryParams]="{ status: 'unfulfilled' }" class="btn-ghost h-8 shrink-0">View all</a>
        </div>
        @if (data(); as d) {
          <ul class="divide-y divide-line" aria-label="Orders to ship">
            @for (o of d.toShip.orders; track o.id) {
              <li class="flex items-center gap-3 px-5 py-3 text-sm">
                <div class="min-w-0 flex-1">
                  <a [routerLink]="['/orders', o.id]" class="font-medium hover:text-accent">#{{ o.number }}</a>
                  <p class="truncate text-xs text-muted">{{ o.customerName }} · {{ o.items }} {{ o.items === 1 ? 'item' : 'items' }} · {{ relative(o.createdAt) }}</p>
                </div>
                <span class="tabular font-medium">{{ price(o.total) }}</span>
              </li>
            } @empty {
              <li class="px-5 py-10 text-center text-sm text-muted">Nothing to ship. All caught up.</li>
            }
          </ul>
        } @else {
          <div class="space-y-3 p-5">
            @for (i of [1, 2, 3, 4, 5]; track i) {
              <div class="h-10 animate-pulse rounded-md bg-surface-2"></div>
            }
          </div>
        }
      </div>

      <div class="card min-w-0">
        <div class="card-header">
          <div>
            <h2 class="card-title">Low stock</h2>
            <p class="text-xs text-muted">
              @if (data(); as d) {
                {{ d.lowStock.total }} {{ d.lowStock.total === 1 ? 'variant' : 'variants' }} at {{ d.lowStock.threshold }} or fewer
              } @else {
                Variants running out
              }
            </p>
          </div>
          <a routerLink="/inventory" [queryParams]="{ level: 'low' }" class="btn-ghost h-8 shrink-0">View all</a>
        </div>
        @if (data(); as d) {
          <ul class="divide-y divide-line" aria-label="Low stock">
            @for (i of d.lowStock.items; track i.sku) {
              <li class="flex items-center gap-3 px-5 py-3 text-sm">
                <div class="min-w-0 flex-1">
                  <a [routerLink]="['/inventory']" [queryParams]="{ q: i.sku }" class="block truncate font-medium hover:text-accent">{{ i.productName }}</a>
                  <p class="truncate text-xs text-muted">{{ i.variantTitle === 'Default' ? i.sku : i.variantTitle + ' · ' + i.sku }}</p>
                </div>
                <span class="badge tabular" [class]="i.quantity === 0 ? 'bg-bad-soft text-bad' : 'bg-warn-soft text-warn'">
                  {{ i.quantity === 0 ? 'Out' : i.quantity + ' left' }}
                </span>
              </li>
            } @empty {
              <li class="px-5 py-10 text-center text-sm text-muted">Every variant is well stocked.</li>
            }
          </ul>
        } @else {
          <div class="space-y-3 p-5">
            @for (i of [1, 2, 3, 4, 5]; track i) {
              <div class="h-10 animate-pulse rounded-md bg-surface-2"></div>
            }
          </div>
        }
      </div>

      <div class="card min-w-0 lg:col-span-2 xl:col-span-1">
        <div class="card-header">
          <div>
            <h2 class="card-title">Top discount codes</h2>
            <p class="text-xs text-muted">Most used in the period</p>
          </div>
          <a routerLink="/discounts" class="btn-ghost h-8 shrink-0">View all</a>
        </div>
        @if (data(); as d) {
          <ul class="divide-y divide-line" aria-label="Top discount codes">
            @for (c of d.topDiscounts; track c.code) {
              <li class="flex items-center gap-3 px-5 py-3 text-sm">
                <div class="min-w-0 flex-1">
                  <a [routerLink]="['/discounts', c.code]" class="font-medium hover:text-accent">{{ c.code }}</a>
                  <p class="text-xs text-muted">{{ c.orders }} {{ c.orders === 1 ? 'order' : 'orders' }}</p>
                </div>
                <span class="tabular text-muted">{{ c.discountTotal ? price(c.discountTotal) + ' off' : 'Free shipping' }}</span>
              </li>
            } @empty {
              <li class="px-5 py-10 text-center text-sm text-muted">No codes were used in this period.</li>
            }
          </ul>
        } @else {
          <div class="space-y-3 p-5">
            @for (i of [1, 2, 3, 4, 5]; track i) {
              <div class="h-10 animate-pulse rounded-md bg-surface-2"></div>
            }
          </div>
        }
      </div>
    </section>
  `,
})
export class OverviewPage {
  private readonly api = inject(OverviewApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly periods: SegmentOption<OverviewPeriod>[] = OVERVIEW_PERIODS.map(({ value, label }) => ({ value, label }));

  /** The period lives in the URL (`?period=90d`), so it can be shared and the Back button works. */
  protected readonly period = toSignal(
    this.route.queryParamMap.pipe(
      map((params) => {
        const value = params.get('period');
        return isOverviewPeriod(value) ? value : DEFAULT_OVERVIEW_PERIOD;
      }),
    ),
    { requireSync: true },
  );

  protected readonly overview = rxResource({
    params: () => this.period(),
    stream: ({ params }) => this.api.getOverview(params),
  });

  /** Keeps the previous data on screen while new data loads (no flicker). */
  protected readonly data = linkedSignal<OverviewData | undefined, OverviewData | undefined>({
    source: () => (this.overview.hasValue() ? this.overview.value() : undefined),
    computation: (next, previous) => next ?? previous?.value,
  });

  protected readonly caption = computed(() => {
    const long = OVERVIEW_PERIODS.find((p) => p.value === this.period())!.long;
    return `vs previous ${long.replace('last ', '')}`;
  });

  protected readonly kpis = computed(() =>
    this.data()?.kpis.map((k) => ({ ...k, ...KPI_META[k.id], formatted: KPI_META[k.id].format(k.value) })),
  );

  protected readonly message = errorMessage;
  protected readonly price = formatPrice;
  protected readonly relative = fmt.relative;

  protected setPeriod(period: OverviewPeriod): void {
    if (period === this.period()) return;
    void this.router.navigate([], { relativeTo: this.route, queryParams: { period }, queryParamsHandling: 'merge' });
  }

  protected exportCsv(): void {
    const data = this.data();
    if (!data) return;
    downloadCsv(
      `emporia-revenue-${data.period}.csv`,
      data.revenueSeries.map((p) => ({
        [data.granularity === 'week' ? 'week_starting' : 'date']: p.date,
        revenue: centsToInput(p.revenue),
        previous_period_revenue: centsToInput(p.previousRevenue),
        orders: p.orders,
      })),
    );
  }
}
