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
import { ActivatedRoute, Router } from '@angular/router';
import { debounceTime, distinctUntilChanged, firstValueFrom } from 'rxjs';
import { errorMessage } from '../../core/api/api-error';
import { AccessService } from '../../core/auth/access.service';
import { Sort } from '../../core/models/page';
import { Icon } from '../../shared/ui/icon';
import { LoadError } from '../../shared/ui/load-error';
import { PageHeader } from '../../shared/ui/page-header';
import { Pagination } from '../../shared/ui/pagination';
import { ToastService } from '../../shared/ui/toast.service';
import { downloadCsv } from '../../shared/utils/csv';
import { ProductThumb } from '../products/components/product-thumb';
import { AddStockDialog } from './components/add-stock-dialog';
import { AdjustStockDialog } from './components/adjust-stock-dialog';
import { StockHistoryDialog } from './components/stock-history-dialog';
import { StockLevelBadge } from './components/stock-level-badge';
import { InventoryApi } from './data-access/inventory.api';
import {
  INVENTORY_TABS,
  InventoryBulkResult,
  InventoryItem,
  InventoryPage as InventoryResult,
  InventoryQuery,
  InventorySortField,
  InventoryTab,
  STOCK_LEVEL_LABELS,
} from './data-access/inventory.models';
import { parseInventoryUrlState, toInventoryQueryParams } from './inventory-url-state';

@Component({
  selector: 'app-inventory-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PageHeader,
    Icon,
    Pagination,
    LoadError,
    DatePipe,
    ProductThumb,
    StockLevelBadge,
    AdjustStockDialog,
    AddStockDialog,
    StockHistoryDialog,
  ],
  template: `
    <app-page-header
      title="Inventory"
      description="Stock for every variant. Committed units are in paid orders that haven't shipped yet."
    >
      <button type="button" class="btn-secondary" (click)="exportAll()" [disabled]="exporting()">
        <app-icon name="download" [size]="16" />
        {{ exporting() ? 'Exporting…' : 'Export CSV' }}
      </button>
    </app-page-header>

    @if (!canAdjust()) {
      <div class="mb-6 rounded-lg bg-surface-2 px-4 py-3 text-sm text-ink-2">
        <p class="flex items-center gap-2">
          <app-icon name="lock" [size]="14" class="shrink-0 text-muted" />
          Only Owners, Admins and Staff can adjust stock.
        </p>
      </div>
    }

    <div class="card">
      <!-- Level tabs. On phones they scroll: the fade on the right says there are more. -->
      <div
        class="flex gap-1 overflow-x-auto border-b border-line px-3 pr-10 [mask-image:linear-gradient(to_right,#000_calc(100%-2.5rem),transparent)] sm:pr-3 sm:[mask-image:none]"
        role="tablist"
        aria-label="Filter by stock level"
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

      <!-- Filters -->
      <div class="flex flex-col gap-3 p-4 md:flex-row md:items-center">
        <label class="relative flex-1">
          <span class="sr-only">Search inventory</span>
          <app-icon
            name="search"
            [size]="16"
            class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            class="input pl-9"
            placeholder="Search by product or SKU…"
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
            <span class="sr-only">Category</span>
            <select class="input md:w-44" [value]="category()" (change)="category.set($any($event.target).value)">
              <option value="all">All categories</option>
              @for (c of categories.value() ?? []; track c) {
                <option [value]="c" [selected]="c === category()">{{ c }}</option>
              }
            </select>
          </label>
        </div>
        @if (product()) {
          <span class="badge self-start bg-accent-soft text-accent md:self-auto">
            Product: {{ result()?.product?.name ?? product() }}
            <button
              type="button"
              class="-mr-1 grid size-5 cursor-pointer place-items-center rounded-full hover:bg-accent/15"
              aria-label="Remove product filter"
              (click)="product.set('')"
            >
              <app-icon name="x" [size]="12" />
            </button>
          </span>
        }
        @if (hasFilters()) {
          <button type="button" class="btn-ghost" (click)="clearFilters()">
            <app-icon name="x" [size]="16" /> Clear
          </button>
        }
      </div>

      <!-- Bulk action -->
      @if (canAdjust() && selected().size > 0) {
        <div
          class="flex flex-wrap items-center justify-between gap-3 border-y border-line bg-accent-soft px-4 py-2.5 text-sm"
          role="region"
          aria-label="Bulk actions"
        >
          <span
            ><span class="font-semibold">{{ selected().size }}</span> selected</span
          >
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn-secondary h-8" (click)="bulkAdding.set(true)">
              <app-icon name="plus" [size]="14" /> Add stock
            </button>
            <button type="button" class="btn-ghost h-8" (click)="clearSelection()">Deselect</button>
          </div>
        </div>
      }

      @if (inventory.error(); as err) {
        <app-load-error class="m-4 block" [message]="message(err)" (retry)="inventory.reload()" />
      }

      <!-- Phone: one card per variant -->
      <ul
        class="divide-y divide-line border-t border-line sm:hidden"
        [class.opacity-60]="inventory.isLoading() && result()"
        aria-label="Inventory"
      >
        @if (result(); as page) {
          @for (i of page.items; track i.sku) {
            <li class="py-3 pr-4" [class.pl-1]="canAdjust()" [class.pl-4]="!canAdjust()">
              <div class="flex items-start gap-1">
                @if (canAdjust()) {
                  <label class="grid size-11 shrink-0 cursor-pointer place-items-center">
                    <input
                      type="checkbox"
                      class="checkbox"
                      [attr.aria-label]="'Select ' + i.productName + ' ' + i.variantTitle"
                      [checked]="selected().has(i.sku)"
                      (change)="toggle(i)"
                    />
                  </label>
                }
                <div class="flex min-w-0 flex-1 items-center gap-3 py-1">
                  <app-product-thumb [name]="i.productName" [category]="i.category" />
                  <span class="min-w-0 flex-1">
                    <span class="block truncate font-medium">{{ i.productName }}</span>
                    <span class="block truncate text-xs text-muted">{{ variantLine(i) }}</span>
                    <span class="mt-1.5 block"><app-stock-level-badge [level]="i.level" /></span>
                  </span>
                  <span class="tabular shrink-0 text-right">
                    <span class="block text-lg leading-tight font-semibold" [class]="levelTone(i)">{{ i.available }}</span>
                    <span class="block text-xs text-muted">available</span>
                  </span>
                </div>
              </div>
              <p class="tabular mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted" [class.pl-11]="canAdjust()">
                <span>{{ i.committed }} committed</span>
                @if (i.incoming; as inc) {
                  <span>+{{ inc.quantity }} incoming, {{ inc.expectedAt | date: 'MMM d' }}</span>
                }
              </p>
              <div class="mt-2 flex gap-2" [class.pl-11]="canAdjust()">
                @if (canAdjust()) {
                  <button
                    type="button"
                    class="btn-secondary h-10"
                    [attr.aria-label]="'Adjust stock of ' + i.sku"
                    (click)="adjusting.set(i)"
                  >
                    <app-icon name="plus" [size]="14" /> Adjust
                  </button>
                }
                <button
                  type="button"
                  class="btn-ghost h-10"
                  [attr.aria-label]="'History of ' + i.sku"
                  (click)="history.set(i)"
                >
                  <app-icon name="clock" [size]="14" /> History
                </button>
              </div>
            </li>
          } @empty {
            <li class="px-4 py-14 text-center">
              <app-icon name="search" [size]="28" class="text-muted" />
              <p class="mt-3 font-medium">No variants match these filters</p>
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
      <div class="relative hidden overflow-x-auto sm:block" [class.opacity-60]="inventory.isLoading() && result()">
        <table class="table min-w-[940px]">
          <thead>
            <tr>
              @if (canAdjust()) {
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
              @for (i of page.items; track i.sku) {
                <tr>
                  @if (canAdjust()) {
                    <td>
                      <input
                        type="checkbox"
                        class="checkbox"
                        [attr.aria-label]="'Select ' + i.productName + ' ' + i.variantTitle"
                        [checked]="selected().has(i.sku)"
                        (change)="toggle(i)"
                      />
                    </td>
                  }
                  <td class="w-14"><app-product-thumb [name]="i.productName" [category]="i.category" /></td>
                  <td>
                    <p class="max-w-60 truncate font-medium">{{ i.productName }}</p>
                    <p class="max-w-60 truncate text-xs text-muted">{{ variantLine(i) }} · {{ i.category }}</p>
                  </td>
                  <td class="tabular text-right">
                    @if (canAdjust()) {
                      <!-- Quick edit: "Set to" with reason "Correction"; the save button appears only if the value changes. -->
                      <div class="flex items-center justify-end gap-1">
                        @if (isDirty(i)) {
                          <button
                            type="button"
                            class="btn-icon size-8"
                            [attr.aria-label]="'Save stock for ' + i.sku"
                            [disabled]="savingSku() === i.sku"
                            (click)="saveDraft(i)"
                          >
                            <app-icon name="check" [size]="16" class="text-good" />
                          </button>
                          <button
                            type="button"
                            class="btn-icon size-8"
                            [attr.aria-label]="'Discard change for ' + i.sku"
                            (click)="discardDraft(i)"
                          >
                            <app-icon name="x" [size]="16" />
                          </button>
                        }
                        <input
                          type="text"
                          inputmode="numeric"
                          autocomplete="off"
                          class="input tabular h-8 w-20 px-2 text-right"
                          [class.text-bad]="!isDirty(i) && i.available === 0"
                          [attr.aria-label]="'Available stock for ' + i.sku"
                          [value]="draftOf(i)"
                          (input)="setDraft(i, $any($event.target).value)"
                          (keydown.enter)="saveDraft(i)"
                          (keydown.escape)="discardDraft(i)"
                        />
                      </div>
                    } @else {
                      <span class="font-medium" [class]="levelTone(i)">{{ i.available }}</span>
                    }
                  </td>
                  <td class="tabular text-right text-ink-2">{{ i.committed }}</td>
                  <td class="tabular text-right text-ink-2">
                    @if (i.incoming; as inc) {
                      <span>+{{ inc.quantity }}</span>
                      <span class="block text-xs text-muted">{{ inc.expectedAt | date: 'MMM d' }}</span>
                    } @else {
                      <span class="text-muted">–</span>
                    }
                  </td>
                  <td><app-stock-level-badge [level]="i.level" /></td>
                  <td class="text-right whitespace-nowrap">
                    @if (canAdjust()) {
                      <button
                        type="button"
                        class="btn-ghost h-8"
                        [attr.aria-label]="'Adjust stock of ' + i.sku"
                        (click)="adjusting.set(i)"
                      >
                        Adjust
                      </button>
                    }
                    <button
                      type="button"
                      class="btn-ghost h-8"
                      [attr.aria-label]="'History of ' + i.sku"
                      (click)="history.set(i)"
                    >
                      History
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td [attr.colspan]="canAdjust() ? 8 : 7" class="py-16 text-center">
                    <app-icon name="search" [size]="28" class="text-muted" />
                    <p class="mt-3 font-medium">No variants match these filters</p>
                    <p class="mt-1 text-sm text-muted">Try a different search or reset the filters.</p>
                    <button type="button" class="btn-secondary mt-4" (click)="clearFilters()">Reset filters</button>
                  </td>
                </tr>
              }
            } @else {
              @for (i of skeletonRows; track i) {
                <tr>
                  <td [attr.colspan]="canAdjust() ? 8 : 7">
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

    @if (adjusting(); as item) {
      <app-adjust-stock-dialog [item]="item" (done)="adjusted($event)" (closed)="adjusting.set(null)" />
    }
    @if (bulkAdding()) {
      <app-add-stock-dialog [skus]="selectedSkus()" (done)="bulkAdded($event)" (closed)="bulkAdding.set(false)" />
    }
    @if (history(); as item) {
      <app-stock-history-dialog [item]="item" (closed)="history.set(null)" />
    }
  `,
})
export class InventoryPage {
  private readonly api = inject(InventoryApi);
  private readonly toast = inject(ToastService);
  private readonly access = inject(AccessService);

  protected readonly message = errorMessage;
  protected readonly tabs = INVENTORY_TABS;
  protected readonly skeletonRows = Array.from({ length: 8 }, (_, i) => i);
  protected readonly canAdjust = computed(() => this.access.can('inventory.adjust'));

  protected readonly columns: { label: string; sort?: InventorySortField; class?: string }[] = [
    { label: '', class: 'w-14' },
    { label: 'Product', sort: 'name' },
    { label: 'Available', sort: 'available', class: 'text-right' },
    { label: 'Committed', sort: 'committed', class: 'text-right' },
    { label: 'Incoming', class: 'text-right' },
    { label: 'Status' },
    { label: '', class: 'text-right' },
  ];

  protected readonly sortOptions: { value: string; label: string }[] = [
    { value: 'name:asc', label: 'Name, A to Z' },
    { value: 'name:desc', label: 'Name, Z to A' },
    { value: 'available:asc', label: 'Available, lowest first' },
    { value: 'available:desc', label: 'Available, highest first' },
    { value: 'committed:desc', label: 'Most committed' },
  ];

  // ── Filter state (starts from the query params and rewrites them) ──
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly initial = parseInventoryUrlState(this.route.snapshot.queryParams);

  protected readonly search = signal(this.initial.search);
  private readonly debouncedSearch = toSignal(toObservable(this.search).pipe(debounceTime(300), distinctUntilChanged()), {
    initialValue: this.initial.search,
  });
  protected readonly tab = signal<InventoryTab>(this.initial.tab);
  protected readonly category = signal(this.initial.category);
  protected readonly product = signal(this.initial.product);
  protected readonly sort = signal<Sort<InventorySortField>>(this.initial.sort);
  protected readonly pageSize = signal(this.initial.pageSize);
  protected readonly sortKey = computed(() => `${this.sort().field}:${this.sort().direction}`);

  /** Goes back to page 1 when a filter, the sorting or the page size changes (the first value comes from the URL). */
  protected readonly page = linkedSignal<unknown[], number>({
    source: () => [this.debouncedSearch(), this.tab(), this.category(), this.product(), this.sort(), this.pageSize()],
    computation: (_source, previous) => (previous ? 1 : this.initial.page),
  });

  private readonly query = computed<InventoryQuery>(() => ({
    tab: this.tab(),
    search: this.debouncedSearch(),
    category: this.category(),
    product: this.product(),
    sort: this.sort(),
    page: this.page(),
    pageSize: this.pageSize(),
  }));

  protected readonly categories = rxResource({ stream: () => this.api.categories() });
  protected readonly inventory = rxResource({
    params: () => this.query(),
    stream: ({ params }) => this.api.list(params),
  });

  /** Last loaded page, kept while the next one arrives. */
  protected readonly result = linkedSignal<InventoryResult | undefined, InventoryResult | undefined>({
    source: () => (this.inventory.hasValue() ? this.inventory.value() : undefined),
    computation: (next, prev) => next ?? prev?.value,
  });

  protected readonly hasFilters = computed(
    () => !!this.search() || this.tab() !== 'all' || this.category() !== 'all' || !!this.product(),
  );

  constructor() {
    // Key of the params last written or read: the two directions do not bounce back to each other.
    let synced = paramsKey(toInventoryQueryParams(this.initial));

    effect(() => {
      const params = toInventoryQueryParams(this.query());
      const key = paramsKey(params);
      if (key === synced) return;
      synced = key;
      untracked(() => this.router.navigate([], { relativeTo: this.route, queryParams: params, replaceUrl: true }));
    });

    // Back/forward, or a link to /inventory with other params (e.g. "Manage stock" of a product).
    this.route.queryParams.pipe(takeUntilDestroyed()).subscribe((params) => {
      const state = parseInventoryUrlState(params);
      const key = paramsKey(toInventoryQueryParams(state));
      if (key === synced) return;
      synced = key;
      this.search.set(state.search);
      this.tab.set(state.tab);
      this.category.set(state.category);
      this.product.set(state.product);
      this.sort.set(state.sort);
      this.pageSize.set(state.pageSize);
      this.page.set(state.page);
    });
  }

  // ── Selection and bulk action ──────────────────────────────────────
  protected readonly selected = signal(new Map<string, InventoryItem>());
  protected readonly selectedSkus = computed(() => [...this.selected().keys()]);
  protected readonly exporting = signal(false);
  protected readonly bulkAdding = signal(false);
  protected readonly adjusting = signal<InventoryItem | null>(null);
  protected readonly history = signal<InventoryItem | null>(null);

  private readonly pageItems = computed(() => this.result()?.items ?? []);
  protected readonly allOnPageSelected = computed(
    () => this.pageItems().length > 0 && this.pageItems().every((i) => this.selected().has(i.sku)),
  );
  protected readonly someOnPageSelected = computed(
    () => !this.allOnPageSelected() && this.pageItems().some((i) => this.selected().has(i.sku)),
  );

  protected toggle(item: InventoryItem): void {
    this.selected.update((map) => {
      const next = new Map(map);
      if (next.has(item.sku)) next.delete(item.sku);
      else next.set(item.sku, item);
      return next;
    });
  }

  protected toggleAllOnPage(): void {
    const selectAll = !this.allOnPageSelected();
    this.selected.update((map) => {
      const next = new Map(map);
      for (const i of this.pageItems()) {
        if (selectAll) next.set(i.sku, i);
        else next.delete(i.sku);
      }
      return next;
    });
  }

  protected clearSelection(): void {
    this.selected.set(new Map());
  }

  // ── Corrections ────────────────────────────────────────────────────────
  protected adjusted(item: InventoryItem): void {
    const before = this.adjusting()?.available;
    this.adjusting.set(null);
    this.drafts.update(({ [item.sku]: _, ...rest }) => rest);
    this.toast.success(`Stock updated: ${item.sku} ${before} → ${item.available}.`);
    this.inventory.reload();
  }

  protected bulkAdded(result: InventoryBulkResult): void {
    this.bulkAdding.set(false);
    const n = result.done.length;
    const skipped = result.skipped.length;
    this.toast.success(
      `Stock added to ${n} ${n === 1 ? 'variant' : 'variants'}.${skipped ? ` ${skipped} skipped: no longer in the catalog.` : ''}`,
    );
    this.clearSelection();
    this.inventory.reload();
  }

  // Quick edit on desktop: draft per SKU, "Set to" with reason "Correction".
  private readonly drafts = signal<Record<string, string>>({});
  protected readonly savingSku = signal<string | null>(null);

  protected draftOf(item: InventoryItem): string {
    return this.drafts()[item.sku] ?? String(item.available);
  }

  protected isDirty(item: InventoryItem): boolean {
    const draft = this.drafts()[item.sku];
    return draft !== undefined && draft.trim() !== String(item.available);
  }

  protected setDraft(item: InventoryItem, value: string): void {
    this.drafts.update((d) => ({ ...d, [item.sku]: value }));
  }

  protected discardDraft(item: InventoryItem): void {
    this.drafts.update(({ [item.sku]: _, ...rest }) => rest);
  }

  protected async saveDraft(item: InventoryItem): Promise<void> {
    if (!this.isDirty(item) || this.savingSku()) return;
    const text = this.draftOf(item).trim();
    if (!/^\d+$/.test(text)) {
      this.toast.error('Enter a whole number of units.');
      return;
    }
    this.savingSku.set(item.sku);
    try {
      const updated = await firstValueFrom(
        this.api.adjust(item.sku, { mode: 'set', quantity: Number(text), reason: 'correction', note: '' }),
      );
      this.discardDraft(item);
      this.toast.success(`Stock updated: ${item.sku} ${item.available} → ${updated.available}.`);
      this.inventory.reload();
    } catch (e) {
      this.toast.error(errorMessage(e));
    } finally {
      this.savingSku.set(null);
    }
  }

  // ── Interactions ───────────────────────────────────────────────────────
  protected toggleSort(field: InventorySortField): void {
    this.sort.update((s) =>
      s.field === field
        ? { field, direction: s.direction === 'asc' ? 'desc' : 'asc' }
        : { field, direction: field === 'name' ? 'asc' : 'desc' },
    );
  }

  protected setSortKey(key: string): void {
    const [field, direction] = key.split(':') as [InventorySortField, 'asc' | 'desc'];
    this.sort.set({ field, direction });
  }

  /** Clears filters and search (tabs and the product filter included). */
  protected clearFilters(): void {
    this.search.set('');
    this.tab.set('all');
    this.category.set('all');
    this.product.set('');
  }

  // ── Texts ─────────────────────────────────────────────────────────────
  /** "TEE-001-M · M / Black"; without options only the SKU. */
  protected variantLine(i: InventoryItem): string {
    return i.variantTitle === 'Default' ? i.sku : `${i.variantTitle} · ${i.sku}`;
  }

  protected levelTone(i: InventoryItem): string {
    return i.level === 'out' ? 'text-bad' : i.level === 'low' ? 'text-warn' : '';
  }

  protected async exportAll(): Promise<void> {
    this.exporting.set(true);
    try {
      const { page: _page, pageSize: _size, ...filters } = this.query();
      const rows = await firstValueFrom(this.api.export(filters));
      if (!rows.length) this.toast.show('No variants to export with these filters.', 'info');
      else downloadCsv('emporia-inventory.csv', rows.map(toCsvRow));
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

function toCsvRow(i: InventoryItem) {
  return {
    sku: i.sku,
    product: i.productName,
    variant: i.variantTitle,
    category: i.category,
    available: i.available,
    committed: i.committed,
    incoming: i.incoming?.quantity ?? 0,
    incoming_expected: i.incoming ? i.incoming.expectedAt.slice(0, 10) : '',
    status: STOCK_LEVEL_LABELS[i.level],
  };
}
