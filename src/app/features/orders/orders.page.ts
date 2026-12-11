import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { rxResource, takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged, firstValueFrom } from 'rxjs';
import { errorMessage } from '../../core/api/api-error';
import { AccessService } from '../../core/auth/access.service';
import { Sort } from '../../core/models/page';
import { SalesChannel } from '../../core/store/store.models';
import { Icon } from '../../shared/ui/icon';
import { LoadError } from '../../shared/ui/load-error';
import { PageHeader } from '../../shared/ui/page-header';
import { Pagination } from '../../shared/ui/pagination';
import { ToastService } from '../../shared/ui/toast.service';
import { downloadCsv } from '../../shared/utils/csv';
import { fmt } from '../../shared/utils/format';
import { formatPrice } from '../../shared/utils/money';
import { FulfillmentBadge, PaymentBadge } from './components/order-badges';
import { OrdersApi } from './data-access/orders.api';
import {
  CHANNEL_LABELS,
  ORDER_PERIODS,
  ORDER_TABS,
  OrderPage,
  OrderPeriod,
  OrderQuery,
  OrderSortField,
  OrderSummary,
  OrderTab,
} from './data-access/orders.models';
import { parseOrdersUrlState, toOrdersQueryParams } from './orders-url-state';

@Component({
  selector: 'app-orders-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, Icon, Pagination, LoadError, RouterLink, PaymentBadge, FulfillmentBadge],
  template: `
    <app-page-header title="Orders" description="Every order, its payment and shipping status.">
      <button type="button" class="btn-secondary" (click)="exportAll()" [disabled]="exporting()">
        <app-icon name="download" [size]="16" />
        {{ exporting() ? 'Exporting…' : 'Export CSV' }}
      </button>
    </app-page-header>

    <div class="card">
      <!-- Status tabs. On phones they scroll: the fade on the right says there are more. -->
      <div
        class="flex gap-1 overflow-x-auto border-b border-line px-3 pr-10 [mask-image:linear-gradient(to_right,#000_calc(100%-2.5rem),transparent)] sm:pr-3 sm:[mask-image:none]"
        role="tablist"
        aria-label="Filter by status"
      >
        @for (t of tabs; track t.value) {
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="tab() === t.value"
            class="-mb-px flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium transition-colors"
            [class]="
              tab() === t.value
                ? 'border-accent text-ink'
                : 'border-transparent text-muted hover:text-ink'
            "
            (click)="tab.set(t.value)"
          >
            {{ t.label }}
            <span class="tabular rounded-full bg-surface-2 px-1.5 py-0.5 text-[11px] text-ink-2">{{
              result()?.counts?.[t.value] ?? '–'
            }}</span>
          </button>
        }
      </div>

      <!-- Customer filter (comes from "View all N orders" on the customer page) -->
      @if (customerId()) {
        <div class="flex px-4 pt-4">
          <span class="badge gap-1 bg-accent-soft text-accent" data-testid="customer-chip">
            Customer: {{ customerLabel() }}
            <button
              type="button"
              class="-mr-1 grid size-5 cursor-pointer place-items-center rounded-full hover:bg-accent/15"
              aria-label="Remove customer filter"
              (click)="customerId.set('')"
            >
              <app-icon name="x" [size]="12" />
            </button>
          </span>
        </div>
      }

      <!-- Filters -->
      <div class="flex flex-col gap-3 p-4 md:flex-row md:items-center">
        <label class="relative flex-1">
          <span class="sr-only">Search orders</span>
          <app-icon
            name="search"
            [size]="16"
            class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            class="input pl-9"
            placeholder="Search by order number, customer name or email…"
            [value]="search()"
            (input)="search.set($any($event.target).value)"
          />
        </label>
        <div class="grid grid-cols-2 gap-3 md:flex">
          <!-- On phones there are no column headers: sorting is chosen here. -->
          <div class="col-span-2 sm:hidden">
            <select
              class="input"
              aria-label="Sort by"
              [value]="sortKey()"
              (change)="setSortKey($any($event.target).value)"
            >
              @for (o of sortOptions; track o.value) {
                <option [value]="o.value" [selected]="o.value === sortKey()">
                  Sort: {{ o.label }}
                </option>
              }
            </select>
          </div>
          <label>
            <span class="sr-only">Channel</span>
            <select
              class="input md:w-44"
              [value]="channel()"
              (change)="channel.set($any($event.target).value)"
            >
              <option value="all">All channels</option>
              @for (c of channels; track c.value) {
                <option [value]="c.value" [selected]="c.value === channel()">{{ c.label }}</option>
              }
            </select>
          </label>
          <label>
            <span class="sr-only">Period</span>
            <select
              class="input md:w-44"
              [value]="period()"
              (change)="period.set($any($event.target).value)"
            >
              @for (p of periods; track p.value) {
                <option [value]="p.value" [selected]="p.value === period()">{{ p.label }}</option>
              }
            </select>
          </label>
        </div>
        @if (hasFilters()) {
          <button type="button" class="btn-ghost" (click)="clearFilters()">
            <app-icon name="x" [size]="16" /> Clear
          </button>
        }
      </div>

      <!-- Bulk actions -->
      @if (selected().size > 0) {
        <div
          class="flex flex-wrap items-center justify-between gap-3 border-y border-line bg-accent-soft px-4 py-2.5 text-sm"
          role="region"
          aria-label="Bulk actions"
        >
          <span
            ><span class="font-semibold">{{ selected().size }}</span> selected</span
          >
          <div class="flex gap-2">
            <button type="button" class="btn-secondary h-8" (click)="exportSelected()">
              <app-icon name="download" [size]="14" /> Export
            </button>
            @if (access.can('orders.manage')) {
              <button
                type="button"
                class="btn-primary h-8"
                [disabled]="fulfilling()"
                (click)="fulfillSelected()"
              >
                <app-icon name="check" [size]="14" />
                {{ fulfilling() ? 'Fulfilling…' : 'Mark as fulfilled' }}
              </button>
            }
            <button type="button" class="btn-ghost h-8" (click)="clearSelection()">Deselect</button>
          </div>
        </div>
      }

      @if (orders.error(); as err) {
        <app-load-error class="m-4 block" [message]="message(err)" (retry)="orders.reload()" />
      }

      <!-- Phone: one card per order -->
      <ul
        class="divide-y divide-line border-t border-line sm:hidden"
        [class.opacity-60]="orders.isLoading() && result()"
        aria-label="Orders"
      >
        @if (result(); as page) {
          @for (order of page.items; track order.id) {
            <li class="flex items-center gap-1 py-2 pr-4 pl-1">
              <label class="grid size-11 shrink-0 cursor-pointer place-items-center">
                <input
                  type="checkbox"
                  class="checkbox"
                  [attr.aria-label]="'Select order #' + order.number"
                  [checked]="selected().has(order.id)"
                  (change)="toggle(order)"
                />
              </label>
              <a
                [routerLink]="['/orders', order.id]"
                [state]="linkState()"
                class="flex min-w-0 flex-1 items-center gap-3 py-1"
              >
                <span class="min-w-0 flex-1">
                  <span class="flex items-baseline gap-2">
                    <span class="font-medium">#{{ order.number }}</span>
                    <span class="text-xs text-muted">{{ date(order.createdAt) }}</span>
                  </span>
                  <span class="block truncate text-sm text-ink-2">{{ order.customerName }}</span>
                  <span class="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <app-payment-badge
                      [status]="order.paymentStatus"
                      [partiallyRefunded]="isPartiallyRefunded(order)"
                    />
                    <app-fulfillment-badge [status]="order.status" [showEmpty]="false" />
                  </span>
                </span>
                <span class="shrink-0 text-right">
                  <span class="tabular block font-medium">{{ price(order.total) }}</span>
                  <span class="block text-xs text-muted">{{ itemsLabel(order) }}</span>
                </span>
              </a>
            </li>
          } @empty {
            <li class="px-4 py-14 text-center">
              <app-icon name="search" [size]="28" class="text-muted" />
              <p class="mt-3 font-medium">No orders match these filters</p>
              <p class="mt-1 text-sm text-muted">Try a different search or reset the filters.</p>
              <button type="button" class="btn-secondary mt-4" (click)="clearFilters()">
                Reset filters
              </button>
            </li>
          }
        } @else {
          @for (i of skeletonRows; track i) {
            <li class="p-4"><div class="h-12 animate-pulse rounded-md bg-surface-2"></div></li>
          }
        }
      </ul>

      <!-- Table (from 640px) -->
      <div
        class="relative hidden overflow-x-auto sm:block"
        [class.opacity-60]="orders.isLoading() && result()"
      >
        <table class="table min-w-[900px]">
          <thead>
            <tr>
              <th class="w-10">
                <input
                  type="checkbox"
                  class="checkbox"
                  aria-label="Select all on this page"
                  [checked]="allOnPageSelected()"
                  [indeterminate]="someOnPageSelected()"
                  (change)="toggleAllOnPage()"
                />
              </th>
              @for (col of columns; track col.label) {
                <th
                  [class]="col.class"
                  [attr.aria-sort]="
                    col.sort
                      ? sort().field === col.sort
                        ? sort().direction === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : 'none'
                      : null
                  "
                >
                  @if (col.sort; as field) {
                    <button
                      type="button"
                      class="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap uppercase hover:text-ink"
                      [class.text-ink]="sort().field === field"
                      (click)="toggleSort(field)"
                    >
                      {{ col.label }}
                      <app-icon
                        [name]="
                          sort().field !== field
                            ? 'arrow-up-down'
                            : sort().direction === 'asc'
                              ? 'arrow-up'
                              : 'arrow-down'
                        "
                        [size]="12"
                        [class.opacity-40]="sort().field !== field"
                      />
                    </button>
                  } @else {
                    {{ col.label }}
                  }
                </th>
              }
            </tr>
          </thead>
          <tbody>
            @if (result(); as page) {
              @for (order of page.items; track order.id) {
                <tr class="cursor-pointer" (click)="openRow($event, order)">
                  <td>
                    <input
                      type="checkbox"
                      class="checkbox"
                      [attr.aria-label]="'Select order #' + order.number"
                      [checked]="selected().has(order.id)"
                      (change)="toggle(order)"
                    />
                  </td>
                  <td>
                    <a
                      [routerLink]="['/orders', order.id]"
                      [state]="linkState()"
                      class="font-medium hover:underline"
                      >#{{ order.number }}</a
                    >
                  </td>
                  <td class="tabular whitespace-nowrap text-ink-2">{{ date(order.createdAt) }}</td>
                  <td>
                    <p class="max-w-56 truncate font-medium">{{ order.customerName }}</p>
                    <p class="max-w-56 truncate text-xs text-muted">{{ order.customerEmail }}</p>
                  </td>
                  <td class="text-ink-2">{{ channelLabels[order.channel] }}</td>
                  <td>
                    <app-payment-badge
                      [status]="order.paymentStatus"
                      [partiallyRefunded]="isPartiallyRefunded(order)"
                    />
                  </td>
                  <td><app-fulfillment-badge [status]="order.status" /></td>
                  <td class="tabular text-right text-ink-2">{{ order.itemCount }}</td>
                  <td class="tabular text-right font-medium">{{ price(order.total) }}</td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="9" class="py-16 text-center">
                    <app-icon name="search" [size]="28" class="text-muted" />
                    <p class="mt-3 font-medium">No orders match these filters</p>
                    <p class="mt-1 text-sm text-muted">
                      Try a different search or reset the filters.
                    </p>
                    <button type="button" class="btn-secondary mt-4" (click)="clearFilters()">
                      Reset filters
                    </button>
                  </td>
                </tr>
              }
            } @else {
              @for (i of skeletonRows; track i) {
                <tr>
                  <td colspan="9"><div class="h-9 animate-pulse rounded-md bg-surface-2"></div></td>
                </tr>
              }
            }
          </tbody>
        </table>
      </div>

      <div class="border-t border-line p-4">
        <app-pagination [(page)]="page" [(pageSize)]="pageSize" [total]="result()?.total ?? 0" />
      </div>
    </div>
  `,
})
export class OrdersPage {
  private readonly api = inject(OrdersApi);
  private readonly toast = inject(ToastService);
  protected readonly access = inject(AccessService);

  protected readonly price = formatPrice;
  protected readonly date = fmt.date;
  protected readonly message = errorMessage;
  protected readonly tabs = ORDER_TABS;
  protected readonly periods = ORDER_PERIODS;
  protected readonly channelLabels = CHANNEL_LABELS;
  protected readonly channels = (Object.entries(CHANNEL_LABELS) as [SalesChannel, string][]).map(
    ([value, label]) => ({ value, label }),
  );
  protected readonly skeletonRows = Array.from({ length: 8 }, (_, i) => i);

  protected readonly columns: { label: string; sort?: OrderSortField; class?: string }[] = [
    { label: 'Order' },
    { label: 'Date', sort: 'createdAt' },
    { label: 'Customer' },
    { label: 'Channel' },
    { label: 'Payment' },
    { label: 'Fulfillment' },
    { label: 'Items', class: 'text-right' },
    { label: 'Total', sort: 'total', class: 'text-right' },
  ];

  protected readonly sortOptions: { value: string; label: string }[] = [
    { value: 'createdAt:desc', label: 'Newest first' },
    { value: 'createdAt:asc', label: 'Oldest first' },
    { value: 'total:desc', label: 'Total, highest first' },
    { value: 'total:asc', label: 'Total, lowest first' },
  ];

  // ── Filter state (starts from the query params and rewrites them) ──
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly initial = parseOrdersUrlState(this.route.snapshot.queryParams);

  protected readonly search = signal(this.initial.search);
  private readonly debouncedSearch = toSignal(
    toObservable(this.search).pipe(debounceTime(300), distinctUntilChanged()),
    {
      initialValue: this.initial.search,
    },
  );
  protected readonly customerId = signal(this.initial.customerId);
  protected readonly tab = signal<OrderTab>(this.initial.tab);
  protected readonly channel = signal<SalesChannel | 'all'>(this.initial.channel);
  protected readonly period = signal<OrderPeriod>(this.initial.period);
  protected readonly sort = signal<Sort<OrderSortField>>(this.initial.sort);
  protected readonly pageSize = signal(this.initial.pageSize);
  protected readonly sortKey = computed(() => `${this.sort().field}:${this.sort().direction}`);

  /** Goes back to page 1 when a filter, the sorting or the page size changes (the first value comes from the URL). */
  protected readonly page = linkedSignal<unknown[], number>({
    source: () => [
      this.debouncedSearch(),
      this.customerId(),
      this.tab(),
      this.channel(),
      this.period(),
      this.sort(),
      this.pageSize(),
    ],
    computation: (_source, previous) => (previous ? 1 : this.initial.page),
  });

  private readonly query = computed<OrderQuery>(() => ({
    tab: this.tab(),
    search: this.debouncedSearch(),
    customerId: this.customerId(),
    channel: this.channel(),
    period: this.period(),
    sort: this.sort(),
    page: this.page(),
    pageSize: this.pageSize(),
  }));

  /** Current filters, passed to the detail page so "Back to orders" finds the same view again. */
  protected readonly linkState = computed(() => ({
    ordersQuery: toOrdersQueryParams(this.query()),
  }));

  protected readonly orders = rxResource({
    params: () => this.query(),
    stream: ({ params }) => this.api.list(params),
  });

  /** Last loaded page, kept while the next one arrives. */
  protected readonly result = linkedSignal<OrderPage | undefined, OrderPage | undefined>({
    source: () => (this.orders.hasValue() ? this.orders.value() : undefined),
    computation: (next, prev) => next ?? prev?.value,
  });

  /** Name of the filtered customer, taken from the rows (all from the same customer). */
  protected readonly customerLabel = computed(
    () => this.result()?.items[0]?.customerName ?? this.customerId(),
  );

  protected readonly hasFilters = computed(
    () =>
      !!this.search() ||
      !!this.customerId() ||
      this.tab() !== 'all' ||
      this.channel() !== 'all' ||
      this.period() !== 'all',
  );

  constructor() {
    // Key of the params last written or read: the two directions do not bounce back to each other.
    let synced = paramsKey(toOrdersQueryParams(this.initial));

    effect(() => {
      const params = toOrdersQueryParams(this.query());
      const key = paramsKey(params);
      if (key === synced) return;
      synced = key;
      untracked(() =>
        this.router.navigate([], { relativeTo: this.route, queryParams: params, replaceUrl: true }),
      );
    });

    // Back/forward, or a link to /orders with other params (e.g. the menu entry).
    this.route.queryParams.pipe(takeUntilDestroyed()).subscribe((params) => {
      const state = parseOrdersUrlState(params);
      const key = paramsKey(toOrdersQueryParams(state));
      if (key === synced) return;
      synced = key;
      this.search.set(state.search);
      this.customerId.set(state.customerId);
      this.tab.set(state.tab);
      this.channel.set(state.channel);
      this.period.set(state.period);
      this.sort.set(state.sort);
      this.pageSize.set(state.pageSize);
      this.page.set(state.page);
    });
  }

  // ── Selection and bulk actions ──────────────────────────────────────
  protected readonly selected = signal(new Map<string, OrderSummary>());
  protected readonly exporting = signal(false);
  protected readonly fulfilling = signal(false);

  private readonly pageItems = computed(() => this.result()?.items ?? []);
  protected readonly allOnPageSelected = computed(
    () => this.pageItems().length > 0 && this.pageItems().every((o) => this.selected().has(o.id)),
  );
  protected readonly someOnPageSelected = computed(
    () => !this.allOnPageSelected() && this.pageItems().some((o) => this.selected().has(o.id)),
  );

  protected toggle(order: OrderSummary): void {
    this.selected.update((map) => {
      const next = new Map(map);
      if (next.has(order.id)) next.delete(order.id);
      else next.set(order.id, order);
      return next;
    });
  }

  protected toggleAllOnPage(): void {
    const selectAll = !this.allOnPageSelected();
    this.selected.update((map) => {
      const next = new Map(map);
      for (const o of this.pageItems()) {
        if (selectAll) next.set(o.id, o);
        else next.delete(o.id);
      }
      return next;
    });
  }

  protected clearSelection(): void {
    this.selected.set(new Map());
  }

  /** Ships in bulk the selected orders that can be shipped (paid and not yet shipped) and says how many it skipped. */
  protected async fulfillSelected(): Promise<void> {
    const all = [...this.selected().values()];
    const eligible = all.filter((o) => o.status === 'paid');
    const skipped = all.length - eligible.length;
    if (!eligible.length) {
      this.toast.error(
        `None of the ${all.length === 1 ? 'selected order' : `${all.length} selected orders`} can be fulfilled: only paid orders that haven't shipped yet qualify.`,
      );
      return;
    }
    this.fulfilling.set(true);
    try {
      const result = await firstValueFrom(this.api.fulfillMany(eligible.map((o) => o.id)));
      const skippedTotal = skipped + result.skipped.length;
      const done = result.fulfilled.length;
      const text = `${done} ${done === 1 ? 'order' : 'orders'} marked as fulfilled.`;
      this.toast.success(
        skippedTotal
          ? `${text} ${skippedTotal} skipped: only paid orders that haven't shipped yet can be fulfilled.`
          : text,
      );
      this.clearSelection();
      this.orders.reload();
    } catch (e) {
      this.toast.error(errorMessage(e));
    } finally {
      this.fulfilling.set(false);
    }
  }

  // ── Interactions ───────────────────────────────────────────────────────
  protected toggleSort(field: OrderSortField): void {
    this.sort.update((s) =>
      s.field === field
        ? { field, direction: s.direction === 'asc' ? 'desc' : 'asc' }
        : { field, direction: 'desc' },
    );
  }

  protected setSortKey(key: string): void {
    const [field, direction] = key.split(':') as [OrderSortField, 'asc' | 'desc'];
    this.sort.set({ field, direction });
  }

  /** Click on the row: opens the order, unless it landed on a link, a checkbox or a button (which handle themselves). */
  protected openRow(event: MouseEvent, order: OrderSummary): void {
    if ((event.target as HTMLElement).closest('a, input, button, label')) return;
    void this.router.navigate(['/orders', order.id], { state: this.linkState() });
  }

  protected isPartiallyRefunded(order: OrderSummary): boolean {
    return order.refunded > 0 && order.refunded < order.total && order.paymentStatus === 'paid';
  }

  protected itemsLabel(order: OrderSummary): string {
    return `${order.itemCount} ${order.itemCount === 1 ? 'item' : 'items'}`;
  }

  /** Clears filters and search (status tabs included). */
  protected clearFilters(): void {
    this.search.set('');
    this.customerId.set('');
    this.tab.set('all');
    this.channel.set('all');
    this.period.set('all');
  }

  protected exportSelected(): void {
    downloadCsv('emporia-orders-selected.csv', [...this.selected().values()].map(toCsvRow));
  }

  protected async exportAll(): Promise<void> {
    this.exporting.set(true);
    try {
      const { page: _page, pageSize: _size, ...filters } = this.query();
      const rows = await firstValueFrom(this.api.export(filters));
      if (!rows.length) this.toast.show('No orders to export with these filters.', 'info');
      else downloadCsv('emporia-orders.csv', rows.map(toCsvRow));
    } catch (e) {
      this.toast.error(errorMessage(e));
    } finally {
      this.exporting.set(false);
    }
  }
}

function paramsKey(params: object): string {
  return JSON.stringify(Object.entries(params).sort(([a], [b]) => a.localeCompare(b)));
}

function toCsvRow(o: OrderSummary) {
  return {
    number: o.number,
    created_at: o.createdAt,
    customer: o.customerName,
    email: o.customerEmail,
    channel: o.channel,
    status: o.status,
    payment_status: o.paymentStatus,
    items: o.itemCount,
    total_eur: (o.total / 100).toFixed(2),
    refunded_eur: (o.refunded / 100).toFixed(2),
  };
}
