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
import { Icon } from '../../shared/ui/icon';
import { LoadError } from '../../shared/ui/load-error';
import { PageHeader } from '../../shared/ui/page-header';
import { Pagination } from '../../shared/ui/pagination';
import { ToastService } from '../../shared/ui/toast.service';
import { formatPrice } from '../../shared/utils/money';
import { DeleteDiscountsDialog } from './components/delete-discounts-dialog';
import { DiscountCode, DiscountStatusBadge } from './components/discount-badges';
import { DiscountsApi } from './data-access/discounts.api';
import {
  DISCOUNT_TABS,
  DiscountBulkAction,
  DiscountBulkResult,
  DiscountPage,
  DiscountQuery,
  DiscountSortField,
  DiscountSummary,
  DiscountTab,
  discountConditions,
  discountPeriod,
  discountValueLabel,
} from './data-access/discounts.models';
import { parseDiscountsUrlState, toDiscountsQueryParams } from './discounts-url-state';

@Component({
  selector: 'app-discounts-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PageHeader,
    Icon,
    Pagination,
    LoadError,
    RouterLink,
    DiscountCode,
    DiscountStatusBadge,
    DeleteDiscountsDialog,
  ],
  template: `
    <app-page-header title="Discounts" description="Discount codes with their conditions, usage and what they bring in.">
      @if (canManage()) {
        <a routerLink="/discounts/new" class="btn-primary">
          <app-icon name="plus" [size]="16" /> New discount
        </a>
      }
    </app-page-header>

    @if (!canManage()) {
      <div class="mb-6 rounded-lg bg-surface-2 px-4 py-3 text-sm text-ink-2">
        <p class="flex items-center gap-2">
          <app-icon name="lock" [size]="14" class="shrink-0 text-muted" />
          Only Owners and Admins can manage discounts.
        </p>
      </div>
    }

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
            [class]="tab() === t.value ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink'"
            (click)="tab.set(t.value)"
          >
            {{ t.label }}
            <span class="tabular rounded-full bg-surface-2 px-1.5 py-0.5 text-[11px] text-ink-2">{{
              result()?.counts?.[t.value] ?? '–'
            }}</span>
          </button>
        }
      </div>

      <!-- Filters -->
      <div class="flex flex-col gap-3 p-4 md:flex-row md:items-center">
        <label class="relative flex-1">
          <span class="sr-only">Search codes</span>
          <app-icon
            name="search"
            [size]="16"
            class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            class="input pl-9"
            placeholder="Search by code…"
            [value]="search()"
            (input)="search.set($any($event.target).value)"
          />
        </label>
        <!-- On phones there are no column headers: sorting is chosen here. -->
        <div class="sm:hidden">
          <select class="input" aria-label="Sort by" [value]="sortKey()" (change)="setSortKey($any($event.target).value)">
            @for (o of sortOptions; track o.value) {
              <option [value]="o.value" [selected]="o.value === sortKey()">Sort: {{ o.label }}</option>
            }
          </select>
        </div>
        @if (hasFilters()) {
          <button type="button" class="btn-ghost" (click)="clearFilters()">
            <app-icon name="x" [size]="16" /> Clear
          </button>
        }
      </div>

      <!-- Bulk actions -->
      @if (canManage() && selected().size > 0) {
        <div
          class="flex flex-wrap items-center justify-between gap-3 border-y border-line bg-accent-soft px-4 py-2.5 text-sm"
          role="region"
          aria-label="Bulk actions"
        >
          <span
            ><span class="font-semibold">{{ selected().size }}</span> selected</span
          >
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn-secondary h-8" [disabled]="busy()" (click)="runBulk('disable')">
              Disable
            </button>
            <button type="button" class="btn-secondary h-8" [disabled]="busy()" (click)="runBulk('enable')">
              Enable
            </button>
            <button type="button" class="btn-secondary h-8 text-bad" [disabled]="busy()" (click)="deleting.set(true)">
              <app-icon name="trash" [size]="14" /> Delete
            </button>
            <button type="button" class="btn-ghost h-8" (click)="clearSelection()">Deselect</button>
          </div>
        </div>
      }

      @if (discounts.error(); as err) {
        <app-load-error class="m-4 block" [message]="message(err)" (retry)="discounts.reload()" />
      }

      <!-- Phone: one card per code -->
      <ul
        class="divide-y divide-line border-t border-line sm:hidden"
        [class.opacity-60]="discounts.isLoading() && result()"
        aria-label="Discount codes"
      >
        @if (result(); as page) {
          @for (d of page.items; track d.code) {
            <li class="py-3 pr-4" [class.pl-1]="canManage()" [class.pl-4]="!canManage()">
              <div class="flex items-start gap-1">
                @if (canManage()) {
                  <label class="grid size-11 shrink-0 cursor-pointer place-items-center">
                    <input
                      type="checkbox"
                      class="checkbox"
                      [attr.aria-label]="'Select ' + d.code"
                      [checked]="selected().has(d.code)"
                      (change)="toggle(d)"
                    />
                  </label>
                }
                <div class="min-w-0 flex-1 py-1">
                  <div class="flex items-center justify-between gap-2">
                    <app-discount-code [code]="d.code" [link]="true" [state]="linkState()" />
                    <app-discount-status-badge [status]="d.status" />
                  </div>
                  <p class="mt-1 font-medium">{{ valueLabel(d) }}</p>
                  <p class="mt-0.5 text-xs text-muted">{{ conditions(d) }}</p>
                  <p class="tabular mt-2 text-xs text-ink-2">
                    {{ usageText(d) }}
                    @if (period(d); as p) {
                      · {{ p }}
                    }
                  </p>
                  @if (d.usageLimit) {
                    <div class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                      <div class="h-full rounded-full bg-accent" [style.width.%]="usagePercent(d)"></div>
                    </div>
                  }
                  <p class="tabular mt-2 flex gap-4 text-xs text-muted">
                    <span>Revenue <b class="text-ink">{{ price(d.revenue) }}</b></span>
                    <span>Discounted <b class="text-ink">{{ discountedText(d) }}</b></span>
                  </p>
                </div>
              </div>
            </li>
          } @empty {
            <li class="px-4 py-14 text-center">
              <app-icon name="search" [size]="28" class="text-muted" />
              <p class="mt-3 font-medium">No discount codes match these filters</p>
              <p class="mt-1 text-sm text-muted">Try a different search or reset the filters.</p>
              <button type="button" class="btn-secondary mt-4" (click)="clearFilters()">Reset filters</button>
            </li>
          }
        } @else {
          @for (i of skeletonRows; track i) {
            <li class="p-4"><div class="h-16 animate-pulse rounded-md bg-surface-2"></div></li>
          }
        }
      </ul>

      <!-- Table (from 640px) -->
      <div class="relative hidden overflow-x-auto sm:block" [class.opacity-60]="discounts.isLoading() && result()">
        <table class="table min-w-[960px]">
          <thead>
            <tr>
              @if (canManage()) {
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
              @for (d of page.items; track d.code) {
                <tr>
                  @if (canManage()) {
                    <td>
                      <input
                        type="checkbox"
                        class="checkbox"
                        [attr.aria-label]="'Select ' + d.code"
                        [checked]="selected().has(d.code)"
                        (change)="toggle(d)"
                      />
                    </td>
                  }
                  <td><app-discount-code [code]="d.code" [link]="true" [state]="linkState()" /></td>
                  <td class="font-medium whitespace-nowrap">{{ valueLabel(d) }}</td>
                  <td class="w-44 max-w-56 text-xs whitespace-normal text-ink-2">{{ conditions(d) }}</td>
                  <td class="min-w-32">
                    <span class="tabular text-ink-2">{{ usageText(d) }}</span>
                    @if (d.usageLimit) {
                      <div
                        class="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2"
                        role="progressbar"
                        [attr.aria-label]="'Usage of ' + d.code"
                        aria-valuemin="0"
                        [attr.aria-valuemax]="d.usageLimit"
                        [attr.aria-valuenow]="d.usageCount"
                      >
                        <div class="h-full rounded-full bg-accent" [style.width.%]="usagePercent(d)"></div>
                      </div>
                    }
                  </td>
                  <td class="w-36 text-ink-2 whitespace-normal">
                    @if (period(d); as p) {
                      {{ p }}
                    } @else {
                      <span class="text-muted">No dates</span>
                    }
                  </td>
                  <td><app-discount-status-badge [status]="d.status" /></td>
                  <!-- Collected and discount granted in a single column, to stay as wide as the card -->
                  <td class="tabular text-right">
                    <span class="block font-medium">{{ price(d.revenue) }}</span>
                    <span class="block text-xs text-muted">{{ discountedText(d) }} discounted</span>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td [attr.colspan]="canManage() ? 8 : 7" class="py-16 text-center">
                    <app-icon name="search" [size]="28" class="text-muted" />
                    <p class="mt-3 font-medium">No discount codes match these filters</p>
                    <p class="mt-1 text-sm text-muted">Try a different search or reset the filters.</p>
                    <button type="button" class="btn-secondary mt-4" (click)="clearFilters()">Reset filters</button>
                  </td>
                </tr>
              }
            } @else {
              @for (i of skeletonRows; track i) {
                <tr>
                  <td [attr.colspan]="canManage() ? 8 : 7">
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

    @if (deleting()) {
      <app-delete-discounts-dialog [codes]="selectedCodes()" (deleted)="deleted($event)" (closed)="deleting.set(false)" />
    }
  `,
})
export class DiscountsPage {
  private readonly api = inject(DiscountsApi);
  private readonly toast = inject(ToastService);
  private readonly access = inject(AccessService);

  protected readonly message = errorMessage;
  protected readonly price = formatPrice;
  protected readonly tabs = DISCOUNT_TABS;
  protected readonly skeletonRows = Array.from({ length: 6 }, (_, i) => i);
  protected readonly canManage = computed(() => this.access.can('discounts.manage'));

  protected readonly columns: { label: string; sort?: DiscountSortField; class?: string }[] = [
    { label: 'Code', sort: 'code' },
    { label: 'Discount' },
    { label: 'Conditions' },
    { label: 'Usage', sort: 'usage' },
    { label: 'Period', sort: 'ends' },
    { label: 'Status' },
    { label: 'Revenue', class: 'text-right' },
  ];

  protected readonly sortOptions: { value: string; label: string }[] = [
    { value: 'code:asc', label: 'Code, A to Z' },
    { value: 'code:desc', label: 'Code, Z to A' },
    { value: 'usage:desc', label: 'Most used' },
    { value: 'ends:asc', label: 'Ending soonest' },
    { value: 'ends:desc', label: 'Ending last' },
  ];

  protected valueLabel(d: DiscountSummary): string {
    return discountValueLabel(d.type, d.value);
  }

  protected conditions(d: DiscountSummary): string {
    return discountConditions(d).join(' · ') || 'No conditions';
  }

  protected period(d: DiscountSummary): string {
    return discountPeriod(d.startsAt, d.endsAt);
  }

  protected usageText(d: DiscountSummary): string {
    return d.usageLimit ? `${d.usageCount} / ${d.usageLimit}` : `${d.usageCount} ${d.usageCount === 1 ? 'use' : 'uses'}`;
  }

  protected usagePercent(d: DiscountSummary): number {
    return d.usageLimit ? Math.min(100, Math.round((d.usageCount / d.usageLimit) * 100)) : 0;
  }

  /** Free shipping takes nothing off the price: no figure. */
  protected discountedText(d: DiscountSummary): string {
    return d.type === 'free_shipping' ? '–' : formatPrice(d.discountTotal);
  }

  // ── Filter state (starts from the query params and rewrites them) ──
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly initial = parseDiscountsUrlState(this.route.snapshot.queryParams);

  protected readonly search = signal(this.initial.search);
  private readonly debouncedSearch = toSignal(toObservable(this.search).pipe(debounceTime(300), distinctUntilChanged()), {
    initialValue: this.initial.search,
  });
  protected readonly tab = signal<DiscountTab>(this.initial.tab);
  protected readonly sort = signal<Sort<DiscountSortField>>(this.initial.sort);
  protected readonly pageSize = signal(this.initial.pageSize);
  protected readonly sortKey = computed(() => `${this.sort().field}:${this.sort().direction}`);

  /** Goes back to page 1 when a filter, the sorting or the page size changes (the first value comes from the URL). */
  protected readonly page = linkedSignal<unknown[], number>({
    source: () => [this.debouncedSearch(), this.tab(), this.sort(), this.pageSize()],
    computation: (_source, previous) => (previous ? 1 : this.initial.page),
  });

  private readonly query = computed<DiscountQuery>(() => ({
    tab: this.tab(),
    search: this.debouncedSearch(),
    sort: this.sort(),
    page: this.page(),
    pageSize: this.pageSize(),
  }));

  /** Current filters, to pass to the detail page so they come back with "Back to discounts". */
  protected readonly linkState = computed(() => ({ discountsQuery: toDiscountsQueryParams(this.query()) }));

  protected readonly discounts = rxResource({
    params: () => this.query(),
    stream: ({ params }) => this.api.list(params),
  });

  /** Last loaded page, kept while the next one arrives. */
  protected readonly result = linkedSignal<DiscountPage | undefined, DiscountPage | undefined>({
    source: () => (this.discounts.hasValue() ? this.discounts.value() : undefined),
    computation: (next, prev) => next ?? prev?.value,
  });

  protected readonly hasFilters = computed(() => !!this.search() || this.tab() !== 'all');

  constructor() {
    // Key of the params last written or read: the two directions do not bounce back to each other.
    let synced = paramsKey(toDiscountsQueryParams(this.initial));

    effect(() => {
      const params = toDiscountsQueryParams(this.query());
      const key = paramsKey(params);
      if (key === synced) return;
      synced = key;
      untracked(() => this.router.navigate([], { relativeTo: this.route, queryParams: params, replaceUrl: true }));
    });

    // Back/forward, or a link to /discounts with other params (e.g. "Back to discounts").
    this.route.queryParams.pipe(takeUntilDestroyed()).subscribe((params) => {
      const state = parseDiscountsUrlState(params);
      const key = paramsKey(toDiscountsQueryParams(state));
      if (key === synced) return;
      synced = key;
      this.search.set(state.search);
      this.tab.set(state.tab);
      this.sort.set(state.sort);
      this.pageSize.set(state.pageSize);
      this.page.set(state.page);
    });
  }

  // ── Selection and bulk actions ──────────────────────────────────────
  protected readonly selected = signal(new Map<string, DiscountSummary>());
  protected readonly selectedCodes = computed(() => [...this.selected().keys()]);
  protected readonly busy = signal(false);
  protected readonly deleting = signal(false);

  private readonly pageItems = computed(() => this.result()?.items ?? []);
  protected readonly allOnPageSelected = computed(
    () => this.pageItems().length > 0 && this.pageItems().every((d) => this.selected().has(d.code)),
  );
  protected readonly someOnPageSelected = computed(
    () => !this.allOnPageSelected() && this.pageItems().some((d) => this.selected().has(d.code)),
  );

  protected toggle(discount: DiscountSummary): void {
    this.selected.update((map) => {
      const next = new Map(map);
      if (next.has(discount.code)) next.delete(discount.code);
      else next.set(discount.code, discount);
      return next;
    });
  }

  protected toggleAllOnPage(): void {
    const selectAll = !this.allOnPageSelected();
    this.selected.update((map) => {
      const next = new Map(map);
      for (const d of this.pageItems()) {
        if (selectAll) next.set(d.code, d);
        else next.delete(d.code);
      }
      return next;
    });
  }

  protected clearSelection(): void {
    this.selected.set(new Map());
  }

  protected async runBulk(action: Exclude<DiscountBulkAction, 'delete'>): Promise<void> {
    this.busy.set(true);
    try {
      const result = await firstValueFrom(this.api.bulk(action, this.selectedCodes()));
      this.report(result, action === 'disable' ? 'disabled' : 'enabled');
    } catch (e) {
      this.toast.error(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected deleted(result: DiscountBulkResult): void {
    this.deleting.set(false);
    this.report(result, 'deleted');
  }

  private report(result: DiscountBulkResult, verb: string): void {
    const n = result.done.length;
    const skipped = result.skipped.length;
    this.toast.success(`${n} ${n === 1 ? 'code' : 'codes'} ${verb}.${skipped ? ` ${skipped} skipped.` : ''}`);
    this.clearSelection();
    this.discounts.reload();
  }

  // ── Interactions ───────────────────────────────────────────────────────
  protected toggleSort(field: DiscountSortField): void {
    this.sort.update((s) =>
      s.field === field
        ? { field, direction: s.direction === 'asc' ? 'desc' : 'asc' }
        : { field, direction: field === 'usage' ? 'desc' : 'asc' },
    );
  }

  protected setSortKey(key: string): void {
    const [field, direction] = key.split(':') as [DiscountSortField, 'asc' | 'desc'];
    this.sort.set({ field, direction });
  }

  /** Clears filters and search (tabs included). */
  protected clearFilters(): void {
    this.search.set('');
    this.tab.set('all');
  }
}

function paramsKey(params: object): string {
  return JSON.stringify(Object.entries(params).sort(([a], [b]) => a.localeCompare(b)));
}
