import { DatePipe } from '@angular/common';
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
import { Avatar } from '../../shared/ui/avatar';
import { Icon } from '../../shared/ui/icon';
import { LoadError } from '../../shared/ui/load-error';
import { PageHeader } from '../../shared/ui/page-header';
import { Pagination } from '../../shared/ui/pagination';
import { ToastService } from '../../shared/ui/toast.service';
import { downloadCsv } from '../../shared/utils/csv';
import { formatPrice } from '../../shared/utils/money';
import { AddTagDialog } from './components/add-tag-dialog';
import { MarketingBadge, TagChip } from './components/customer-badges';
import { CustomersApi } from './data-access/customers.api';
import {
  CUSTOMER_RULES,
  CUSTOMER_TABS,
  CustomerBulkResult,
  CustomerPage,
  CustomerQuery,
  CustomerSegment,
  CustomerSortField,
  CustomerSummary,
} from './data-access/customers.models';
import { parseCustomersUrlState, toCustomersQueryParams } from './customers-url-state';

@Component({
  selector: 'app-customers-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PageHeader,
    Icon,
    Avatar,
    Pagination,
    LoadError,
    DatePipe,
    RouterLink,
    MarketingBadge,
    TagChip,
    AddTagDialog,
  ],
  template: `
    <app-page-header title="Customers" description="Everyone who has ordered or signed up, with what they have spent.">
      <button type="button" class="btn-secondary" (click)="exportAll()" [disabled]="exporting()">
        <app-icon name="download" [size]="16" />
        {{ exporting() ? 'Exporting…' : 'Export CSV' }}
      </button>
    </app-page-header>

    @if (!canWrite()) {
      <div class="mb-6 rounded-lg bg-surface-2 px-4 py-3 text-sm text-ink-2">
        <p class="flex items-center gap-2">
          <app-icon name="lock" [size]="14" class="shrink-0 text-muted" />
          Only Owners, Admins and Staff can edit customers.
        </p>
      </div>
    }

    <div class="card">
      <!-- Segment tabs. On phones they scroll: the fade on the right says there are more. -->
      <div
        class="flex gap-1 overflow-x-auto border-b border-line px-3 pr-10 [mask-image:linear-gradient(to_right,#000_calc(100%-2.5rem),transparent)] sm:pr-3 sm:[mask-image:none]"
        role="tablist"
        aria-label="Filter by segment"
      >
        @for (t of tabs; track t.value) {
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="tab() === t.value"
            class="-mb-px flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium transition-colors"
            [class]="
              tab() === t.value ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink'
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
      @if (tab() !== 'all') {
        <p class="border-b border-line px-4 py-2 text-xs text-muted">{{ segmentHint() }}</p>
      }

      <!-- Filters -->
      <div class="flex flex-col gap-3 p-4 md:flex-row md:items-center">
        <label class="relative flex-1">
          <span class="sr-only">Search customers</span>
          <app-icon
            name="search"
            [size]="16"
            class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            class="input pl-9"
            placeholder="Search by name or email…"
            [value]="search()"
            (input)="search.set($any($event.target).value)"
          />
        </label>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 md:flex">
          <!-- On phones there are no column headers: sorting is chosen here. -->
          <div class="sm:hidden">
            <select
              class="input"
              aria-label="Sort by"
              [value]="sortKey()"
              (change)="setSortKey($any($event.target).value)"
            >
              @for (o of sortOptions; track o.value) {
                <option [value]="o.value" [selected]="o.value === sortKey()">Sort: {{ o.label }}</option>
              }
            </select>
          </div>
          <label>
            <span class="sr-only">Country</span>
            <select class="input md:w-44" [value]="country()" (change)="country.set($any($event.target).value)">
              <option value="all">All countries</option>
              @for (c of countries.value() ?? []; track c) {
                <option [value]="c" [selected]="c === country()">{{ countryName(c) }}</option>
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

      <!-- Bulk action -->
      @if (canWrite() && selected().size > 0) {
        <div
          class="flex flex-wrap items-center justify-between gap-3 border-y border-line bg-accent-soft px-4 py-2.5 text-sm"
          role="region"
          aria-label="Bulk actions"
        >
          <span
            ><span class="font-semibold">{{ selected().size }}</span> selected</span
          >
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn-secondary h-8" (click)="tagging.set(true)">
              <app-icon name="tag" [size]="14" /> Add tag
            </button>
            <button type="button" class="btn-ghost h-8" (click)="clearSelection()">Deselect</button>
          </div>
        </div>
      }

      @if (customers.error(); as err) {
        <app-load-error class="m-4 block" [message]="message(err)" (retry)="customers.reload()" />
      }

      <!-- Phone: one card per customer -->
      <ul
        class="divide-y divide-line border-t border-line sm:hidden"
        [class.opacity-60]="customers.isLoading() && result()"
        aria-label="Customers"
      >
        @if (result(); as page) {
          @for (c of page.items; track c.id) {
            <li class="py-3 pr-4" [class.pl-1]="canWrite()" [class.pl-4]="!canWrite()">
              <div class="flex items-start gap-1">
                @if (canWrite()) {
                  <label class="grid size-11 shrink-0 cursor-pointer place-items-center">
                    <input
                      type="checkbox"
                      class="checkbox"
                      [attr.aria-label]="'Select ' + c.name"
                      [checked]="selected().has(c.id)"
                      (change)="toggle(c)"
                    />
                  </label>
                }
                <a
                  [routerLink]="['/customers', c.id]"
                  [state]="linkState()"
                  class="flex min-w-0 flex-1 items-center gap-3 py-1"
                >
                  <app-avatar [name]="c.name" />
                  <span class="min-w-0 flex-1">
                    <span class="block truncate font-medium">{{ c.name }}</span>
                    <span class="block truncate text-xs text-muted">{{ c.email }}</span>
                  </span>
                  <span class="tabular shrink-0 text-right">
                    <span class="block font-semibold">{{ price(c.totalSpent) }}</span>
                    <span class="block text-xs text-muted">{{ c.orders }} {{ c.orders === 1 ? 'order' : 'orders' }}</span>
                  </span>
                </a>
              </div>
              <p class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted" [class.pl-11]="canWrite()">
                <span>{{ countryName(c.country) }}</span>
                <span>
                  @if (c.lastOrderAt) {
                    Last order {{ c.lastOrderAt | date: 'MMM d, y' }}
                  } @else {
                    No orders yet
                  }
                </span>
              </p>
              <p class="mt-1.5 flex flex-wrap gap-1.5" [class.pl-11]="canWrite()">
                <app-marketing-badge [subscribed]="c.marketingOptIn" />
                @for (t of c.tags; track t) {
                  <app-tag-chip [tag]="t" />
                }
              </p>
            </li>
          } @empty {
            <li class="px-4 py-14 text-center">
              <app-icon name="search" [size]="28" class="text-muted" />
              <p class="mt-3 font-medium">No customers match these filters</p>
              <p class="mt-1 text-sm text-muted">Try a different search or reset the filters.</p>
              <button type="button" class="btn-secondary mt-4" (click)="clearFilters()">Reset filters</button>
            </li>
          }
        } @else {
          @for (i of skeletonRows; track i) {
            <li class="p-4"><div class="h-12 animate-pulse rounded-md bg-surface-2"></div></li>
          }
        }
      </ul>

      <!-- Table (from 640px) -->
      <div class="relative hidden overflow-x-auto sm:block" [class.opacity-60]="customers.isLoading() && result()">
        <table class="table min-w-[900px]">
          <thead>
            <tr>
              @if (canWrite()) {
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
              }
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
              @for (c of page.items; track c.id) {
                <tr>
                  @if (canWrite()) {
                    <td>
                      <input
                        type="checkbox"
                        class="checkbox"
                        [attr.aria-label]="'Select ' + c.name"
                        [checked]="selected().has(c.id)"
                        (change)="toggle(c)"
                      />
                    </td>
                  }
                  <td class="w-12"><app-avatar [name]="c.name" [size]="32" /></td>
                  <td>
                    <a
                      [routerLink]="['/customers', c.id]"
                      [state]="linkState()"
                      class="block max-w-64 truncate font-medium hover:underline"
                      >{{ c.name }}</a
                    >
                    <p class="max-w-64 truncate text-xs text-muted">{{ c.email }}</p>
                    @if (c.tags.length) {
                      <p class="mt-1 flex flex-wrap gap-1">
                        @for (t of c.tags; track t) {
                          <app-tag-chip [tag]="t" />
                        }
                      </p>
                    }
                  </td>
                  <td>{{ countryName(c.country) }}</td>
                  <td class="tabular text-right">{{ c.orders }}</td>
                  <td class="tabular text-right font-medium">{{ price(c.totalSpent) }}</td>
                  <td class="whitespace-nowrap text-ink-2">
                    @if (c.lastOrderAt) {
                      {{ c.lastOrderAt | date: 'MMM d, y' }}
                    } @else {
                      <span class="text-muted">–</span>
                    }
                  </td>
                  <td><app-marketing-badge [subscribed]="c.marketingOptIn" /></td>
                </tr>
              } @empty {
                <tr>
                  <td [attr.colspan]="canWrite() ? 8 : 7" class="py-16 text-center">
                    <app-icon name="search" [size]="28" class="text-muted" />
                    <p class="mt-3 font-medium">No customers match these filters</p>
                    <p class="mt-1 text-sm text-muted">Try a different search or reset the filters.</p>
                    <button type="button" class="btn-secondary mt-4" (click)="clearFilters()">Reset filters</button>
                  </td>
                </tr>
              }
            } @else {
              @for (i of skeletonRows; track i) {
                <tr>
                  <td [attr.colspan]="canWrite() ? 8 : 7">
                    <div class="h-9 animate-pulse rounded-md bg-surface-2"></div>
                  </td>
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

    @if (tagging()) {
      <app-add-tag-dialog [ids]="selectedIds()" (done)="tagged($event)" (closed)="tagging.set(false)" />
    }
  `,
})
export class CustomersPage {
  private readonly api = inject(CustomersApi);
  private readonly toast = inject(ToastService);
  private readonly access = inject(AccessService);

  protected readonly message = errorMessage;
  protected readonly price = formatPrice;
  protected readonly tabs = CUSTOMER_TABS;
  protected readonly skeletonRows = Array.from({ length: 8 }, (_, i) => i);
  protected readonly canWrite = computed(() => this.access.can('customers.write'));
  private readonly regions = new Intl.DisplayNames(['en'], { type: 'region' });
  protected readonly countryName = (code: string) => this.regions.of(code) ?? code;

  protected readonly columns: { label: string; sort?: CustomerSortField; class?: string }[] = [
    { label: '', class: 'w-12' },
    { label: 'Customer', sort: 'name' },
    { label: 'Country' },
    { label: 'Orders', sort: 'orders', class: 'text-right' },
    { label: 'Total spent', sort: 'spent', class: 'text-right' },
    { label: 'Last order', sort: 'lastOrder' },
    { label: 'Marketing' },
  ];

  protected readonly sortOptions: { value: string; label: string }[] = [
    { value: 'name:asc', label: 'Name, A to Z' },
    { value: 'name:desc', label: 'Name, Z to A' },
    { value: 'spent:desc', label: 'Total spent, highest first' },
    { value: 'orders:desc', label: 'Most orders' },
    { value: 'lastOrder:desc', label: 'Last order, newest first' },
    { value: 'since:desc', label: 'Customer since, newest first' },
  ];

  // ── Filter state (starts from the query params and rewrites them) ──
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly initial = parseCustomersUrlState(this.route.snapshot.queryParams);

  protected readonly search = signal(this.initial.search);
  private readonly debouncedSearch = toSignal(toObservable(this.search).pipe(debounceTime(300), distinctUntilChanged()), {
    initialValue: this.initial.search,
  });
  protected readonly tab = signal<CustomerSegment>(this.initial.tab);
  protected readonly country = signal(this.initial.country);
  protected readonly sort = signal<Sort<CustomerSortField>>(this.initial.sort);
  protected readonly pageSize = signal(this.initial.pageSize);
  protected readonly sortKey = computed(() => `${this.sort().field}:${this.sort().direction}`);

  /** Goes back to page 1 when a filter, the sorting or the page size changes (the first value comes from the URL). */
  protected readonly page = linkedSignal<unknown[], number>({
    source: () => [this.debouncedSearch(), this.tab(), this.country(), this.sort(), this.pageSize()],
    computation: (_source, previous) => (previous ? 1 : this.initial.page),
  });

  private readonly query = computed<CustomerQuery>(() => ({
    tab: this.tab(),
    search: this.debouncedSearch(),
    country: this.country(),
    sort: this.sort(),
    page: this.page(),
    pageSize: this.pageSize(),
  }));

  /** Current filters, to pass to the detail page so they come back with "Back to customers". */
  protected readonly linkState = computed(() => ({ customersQuery: toCustomersQueryParams(this.query()) }));

  protected readonly countries = rxResource({ stream: () => this.api.countries() });
  protected readonly customers = rxResource({
    params: () => this.query(),
    stream: ({ params }) => this.api.list(params),
  });

  /** Last loaded page, kept while the next one arrives. */
  protected readonly result = linkedSignal<CustomerPage | undefined, CustomerPage | undefined>({
    source: () => (this.customers.hasValue() ? this.customers.value() : undefined),
    computation: (next, prev) => next ?? prev?.value,
  });

  protected readonly hasFilters = computed(() => !!this.search() || this.tab() !== 'all' || this.country() !== 'all');

  /** What the chosen tab means (the real rules live on the server, here only the explanation). */
  protected readonly segmentHint = computed(() => {
    const R = CUSTOMER_RULES;
    switch (this.tab()) {
      case 'new':
        return `First order in the last ${R.newDays} days.`;
      case 'returning':
        return `${R.returningOrders} or more orders.`;
      case 'vip': {
        const min = this.result()?.vipThreshold;
        return `The top ${R.vipShare * 100}% of customers by total spent${min ? `, ${this.price(min)} or more` : ''}.`;
      }
      case 'at_risk':
        return `${R.atRiskMinOrders} or more orders, but none in the last ${R.atRiskDays} days.`;
      case 'subscribed':
        return 'Agreed to receive marketing emails.';
      default:
        return '';
    }
  });

  constructor() {
    // Key of the params last written or read: the two directions do not bounce back to each other.
    let synced = paramsKey(toCustomersQueryParams(this.initial));

    effect(() => {
      const params = toCustomersQueryParams(this.query());
      const key = paramsKey(params);
      if (key === synced) return;
      synced = key;
      untracked(() => this.router.navigate([], { relativeTo: this.route, queryParams: params, replaceUrl: true }));
    });

    // Back/forward, or a link to /customers with other params (e.g. "Back to customers").
    this.route.queryParams.pipe(takeUntilDestroyed()).subscribe((params) => {
      const state = parseCustomersUrlState(params);
      const key = paramsKey(toCustomersQueryParams(state));
      if (key === synced) return;
      synced = key;
      this.search.set(state.search);
      this.tab.set(state.tab);
      this.country.set(state.country);
      this.sort.set(state.sort);
      this.pageSize.set(state.pageSize);
      this.page.set(state.page);
    });
  }

  // ── Selection and bulk action ──────────────────────────────────────
  protected readonly selected = signal(new Map<string, CustomerSummary>());
  protected readonly selectedIds = computed(() => [...this.selected().keys()]);
  protected readonly exporting = signal(false);
  protected readonly tagging = signal(false);

  private readonly pageItems = computed(() => this.result()?.items ?? []);
  protected readonly allOnPageSelected = computed(
    () => this.pageItems().length > 0 && this.pageItems().every((c) => this.selected().has(c.id)),
  );
  protected readonly someOnPageSelected = computed(
    () => !this.allOnPageSelected() && this.pageItems().some((c) => this.selected().has(c.id)),
  );

  protected toggle(customer: CustomerSummary): void {
    this.selected.update((map) => {
      const next = new Map(map);
      if (next.has(customer.id)) next.delete(customer.id);
      else next.set(customer.id, customer);
      return next;
    });
  }

  protected toggleAllOnPage(): void {
    const selectAll = !this.allOnPageSelected();
    this.selected.update((map) => {
      const next = new Map(map);
      for (const c of this.pageItems()) {
        if (selectAll) next.set(c.id, c);
        else next.delete(c.id);
      }
      return next;
    });
  }

  protected clearSelection(): void {
    this.selected.set(new Map());
  }

  protected tagged({ result, tag }: { result: CustomerBulkResult; tag: string }): void {
    this.tagging.set(false);
    const n = result.done.length;
    const skipped = result.skipped.length;
    this.toast.success(
      `Tag "${tag}" added to ${n} ${n === 1 ? 'customer' : 'customers'}.${skipped ? ` ${skipped} skipped.` : ''}`,
    );
    this.clearSelection();
    this.customers.reload();
  }

  // ── Interactions ───────────────────────────────────────────────────────
  protected toggleSort(field: CustomerSortField): void {
    this.sort.update((s) =>
      s.field === field
        ? { field, direction: s.direction === 'asc' ? 'desc' : 'asc' }
        : { field, direction: field === 'name' ? 'asc' : 'desc' },
    );
  }

  protected setSortKey(key: string): void {
    const [field, direction] = key.split(':') as [CustomerSortField, 'asc' | 'desc'];
    this.sort.set({ field, direction });
  }

  /** Clears filters and search (tabs included). */
  protected clearFilters(): void {
    this.search.set('');
    this.tab.set('all');
    this.country.set('all');
  }

  protected async exportAll(): Promise<void> {
    this.exporting.set(true);
    try {
      const { page: _page, pageSize: _size, ...filters } = this.query();
      const rows = await firstValueFrom(this.api.export(filters));
      if (!rows.length) this.toast.show('No customers to export with these filters.', 'info');
      else downloadCsv('emporia-customers.csv', rows.map(toCsvRow));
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

function toCsvRow(c: CustomerSummary) {
  return {
    name: c.name,
    email: c.email,
    country: c.country,
    orders: c.orders,
    total_spent: (c.totalSpent / 100).toFixed(2),
    last_order: c.lastOrderAt ? c.lastOrderAt.slice(0, 10) : '',
    customer_since: c.createdAt.slice(0, 10),
    marketing: c.marketingOptIn ? 'subscribed' : 'not subscribed',
    tags: c.tags.join(' '),
  };
}
