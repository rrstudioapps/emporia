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
import { ProductStatus } from '../../core/store/store.models';
import { Icon } from '../../shared/ui/icon';
import { LoadError } from '../../shared/ui/load-error';
import { PageHeader } from '../../shared/ui/page-header';
import { Pagination } from '../../shared/ui/pagination';
import { ToastService } from '../../shared/ui/toast.service';
import { downloadCsv } from '../../shared/utils/csv';
import { formatPrice } from '../../shared/utils/money';
import { DeleteProductsDialog } from './components/delete-products-dialog';
import { ProductStatusBadge } from './components/product-badges';
import { ProductThumb } from './components/product-thumb';
import { ProductsApi } from './data-access/products.api';
import {
  PRODUCT_TABS,
  ProductPage,
  ProductQuery,
  ProductSortField,
  ProductSummary,
  ProductTab,
  STOCK_FILTERS,
  StockFilter,
} from './data-access/products.models';
import { parseProductsUrlState, toProductsQueryParams } from './products-url-state';

@Component({
  selector: 'app-products-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PageHeader,
    Icon,
    Pagination,
    LoadError,
    RouterLink,
    ProductThumb,
    ProductStatusBadge,
    DeleteProductsDialog,
  ],
  template: `
    <app-page-header title="Products" description="Your catalog: prices, variants and stock levels.">
      <button type="button" class="btn-secondary" (click)="exportAll()" [disabled]="exporting()">
        <app-icon name="download" [size]="16" />
        {{ exporting() ? 'Exporting…' : 'Export CSV' }}
      </button>
      @if (canWrite()) {
        <a routerLink="/products/new" class="btn-primary">
          <app-icon name="plus" [size]="16" /> New product
        </a>
      }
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

      <!-- Filters -->
      <div class="flex flex-col gap-3 p-4 md:flex-row md:items-center">
        <label class="relative flex-1">
          <span class="sr-only">Search products</span>
          <app-icon
            name="search"
            [size]="16"
            class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            class="input pl-9"
            placeholder="Search by name or SKU…"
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
            <span class="sr-only">Category</span>
            <select
              class="input md:w-44"
              [value]="category()"
              (change)="category.set($any($event.target).value)"
            >
              <option value="all">All categories</option>
              @for (c of categories.value() ?? []; track c) {
                <option [value]="c" [selected]="c === category()">{{ c }}</option>
              }
            </select>
          </label>
          <label>
            <span class="sr-only">Stock level</span>
            <select
              class="input md:w-44"
              [value]="stock()"
              (change)="stock.set($any($event.target).value)"
            >
              @for (s of stockFilters; track s.value) {
                <option [value]="s.value" [selected]="s.value === stock()">{{ s.label }}</option>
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
            <button type="button" class="btn-secondary h-8" [disabled]="busy()" (click)="setStatus('active')">
              <app-icon name="circle-check" [size]="14" /> Set active
            </button>
            <button type="button" class="btn-secondary h-8" [disabled]="busy()" (click)="setStatus('draft')">
              <app-icon name="file-text" [size]="14" /> Set as draft
            </button>
            <button type="button" class="btn-secondary h-8" [disabled]="busy()" (click)="setStatus('archived')">
              <app-icon name="circle-x" [size]="14" /> Archive
            </button>
            <button type="button" class="btn-secondary h-8 text-bad" [disabled]="busy()" (click)="deleting.set(true)">
              <app-icon name="trash" [size]="14" /> Delete
            </button>
            <button type="button" class="btn-ghost h-8" (click)="clearSelection()">Deselect</button>
          </div>
        </div>
      }

      @if (products.error(); as err) {
        <app-load-error class="m-4 block" [message]="message(err)" (retry)="products.reload()" />
      }

      <!-- Phone: one card per product -->
      <ul
        class="divide-y divide-line border-t border-line sm:hidden"
        [class.opacity-60]="products.isLoading() && result()"
        aria-label="Products"
      >
        @if (result(); as page) {
          @for (p of page.items; track p.id) {
            <li class="flex items-center gap-1 py-2 pr-4" [class.pl-1]="canWrite()" [class.pl-4]="!canWrite()">
              @if (canWrite()) {
                <label class="grid size-11 shrink-0 cursor-pointer place-items-center">
                  <input
                    type="checkbox"
                    class="checkbox"
                    [attr.aria-label]="'Select ' + p.name"
                    [checked]="selected().has(p.id)"
                    (change)="toggle(p)"
                  />
                </label>
              }
              <a
                [routerLink]="['/products', p.id]"
                [state]="linkState()"
                class="flex min-w-0 flex-1 items-center gap-3 py-1"
              >
                <app-product-thumb [name]="p.name" [category]="p.category" />
                <span class="min-w-0 flex-1">
                  <span class="block truncate font-medium">{{ p.name }}</span>
                  <span class="block truncate text-xs text-muted">{{ p.sku }}</span>
                  <span class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <app-product-status-badge [status]="p.status" />
                    <span class="text-xs" [class]="stockTone(p)">{{ stockLabel(p) }}</span>
                  </span>
                </span>
                <span class="shrink-0 text-right">
                  <span class="tabular block font-medium">{{ priceLabel(p) }}</span>
                  <span class="block text-xs text-muted">{{ p.sold }} sold</span>
                </span>
              </a>
            </li>
          } @empty {
            <li class="px-4 py-14 text-center">
              <app-icon name="search" [size]="28" class="text-muted" />
              <p class="mt-3 font-medium">No products match these filters</p>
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
        [class.opacity-60]="products.isLoading() && result()"
      >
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
              @for (p of page.items; track p.id) {
                <tr class="cursor-pointer" (click)="openRow($event, p)">
                  @if (canWrite()) {
                    <td>
                      <input
                        type="checkbox"
                        class="checkbox"
                        [attr.aria-label]="'Select ' + p.name"
                        [checked]="selected().has(p.id)"
                        (change)="toggle(p)"
                      />
                    </td>
                  }
                  <td class="w-14"><app-product-thumb [name]="p.name" [category]="p.category" /></td>
                  <td>
                    <a
                      [routerLink]="['/products', p.id]"
                      [state]="linkState()"
                      class="block max-w-72 truncate font-medium hover:underline"
                      >{{ p.name }}</a
                    >
                    <p class="text-xs text-muted">{{ p.sku }} · {{ p.category }}</p>
                  </td>
                  <td><app-product-status-badge [status]="p.status" /></td>
                  <td>
                    <p [class]="stockTone(p)">{{ stockLabel(p) }}</p>
                    @if (stockNote(p); as note) {
                      <p class="text-xs" [class]="stockTone(p)">{{ note }}</p>
                    }
                  </td>
                  <td class="tabular text-right">
                    <span class="font-medium">{{ priceLabel(p) }}</span>
                    @if (p.compareAtPrice && p.priceMin === p.priceMax) {
                      <span class="ml-1.5 text-xs text-muted line-through">{{ price(p.compareAtPrice) }}</span>
                    }
                  </td>
                  <td class="tabular text-right text-ink-2">{{ p.sold }}</td>
                </tr>
              } @empty {
                <tr>
                  <td [attr.colspan]="canWrite() ? 7 : 6" class="py-16 text-center">
                    <app-icon name="search" [size]="28" class="text-muted" />
                    <p class="mt-3 font-medium">No products match these filters</p>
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
                  <td [attr.colspan]="canWrite() ? 7 : 6">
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
      <app-delete-products-dialog
        [products]="selectedList()"
        (deleted)="deleted($event)"
        (closed)="deleting.set(false)"
      />
    }
  `,
})
export class ProductsPage {
  private readonly api = inject(ProductsApi);
  private readonly toast = inject(ToastService);
  private readonly access = inject(AccessService);

  protected readonly price = formatPrice;
  protected readonly message = errorMessage;
  protected readonly tabs = PRODUCT_TABS;
  protected readonly stockFilters = STOCK_FILTERS;
  protected readonly skeletonRows = Array.from({ length: 8 }, (_, i) => i);
  protected readonly canWrite = computed(() => this.access.can('products.write'));

  protected readonly columns: { label: string; sort?: ProductSortField; class?: string }[] = [
    { label: '', class: 'w-14' },
    { label: 'Product', sort: 'name' },
    { label: 'Status' },
    { label: 'Inventory', sort: 'stock' },
    { label: 'Price', sort: 'price', class: 'text-right' },
    { label: 'Sold', sort: 'sold', class: 'text-right' },
  ];

  protected readonly sortOptions: { value: string; label: string }[] = [
    { value: 'name:asc', label: 'Name, A to Z' },
    { value: 'name:desc', label: 'Name, Z to A' },
    { value: 'price:desc', label: 'Price, highest first' },
    { value: 'price:asc', label: 'Price, lowest first' },
    { value: 'stock:asc', label: 'Stock, lowest first' },
    { value: 'stock:desc', label: 'Stock, highest first' },
    { value: 'sold:desc', label: 'Best selling' },
  ];

  // ── Filter state (starts from the query params and rewrites them) ──
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly initial = parseProductsUrlState(this.route.snapshot.queryParams);

  protected readonly search = signal(this.initial.search);
  private readonly debouncedSearch = toSignal(
    toObservable(this.search).pipe(debounceTime(300), distinctUntilChanged()),
    { initialValue: this.initial.search },
  );
  protected readonly tab = signal<ProductTab>(this.initial.tab);
  protected readonly category = signal(this.initial.category);
  protected readonly stock = signal<StockFilter>(this.initial.stock);
  protected readonly sort = signal<Sort<ProductSortField>>(this.initial.sort);
  protected readonly pageSize = signal(this.initial.pageSize);
  protected readonly sortKey = computed(() => `${this.sort().field}:${this.sort().direction}`);

  /** Goes back to page 1 when a filter, the sorting or the page size changes (the first value comes from the URL). */
  protected readonly page = linkedSignal<unknown[], number>({
    source: () => [
      this.debouncedSearch(),
      this.tab(),
      this.category(),
      this.stock(),
      this.sort(),
      this.pageSize(),
    ],
    computation: (_source, previous) => (previous ? 1 : this.initial.page),
  });

  private readonly query = computed<ProductQuery>(() => ({
    tab: this.tab(),
    search: this.debouncedSearch(),
    category: this.category(),
    stock: this.stock(),
    sort: this.sort(),
    page: this.page(),
    pageSize: this.pageSize(),
  }));

  /** Current filters, passed to the detail page so "Back to products" finds the same view again. */
  protected readonly linkState = computed(() => ({
    productsQuery: toProductsQueryParams(this.query()),
  }));

  protected readonly categories = rxResource({ stream: () => this.api.categories() });
  protected readonly products = rxResource({
    params: () => this.query(),
    stream: ({ params }) => this.api.list(params),
  });

  /** Last loaded page, kept while the next one arrives. */
  protected readonly result = linkedSignal<ProductPage | undefined, ProductPage | undefined>({
    source: () => (this.products.hasValue() ? this.products.value() : undefined),
    computation: (next, prev) => next ?? prev?.value,
  });

  protected readonly hasFilters = computed(
    () =>
      !!this.search() ||
      this.tab() !== 'all' ||
      this.category() !== 'all' ||
      this.stock() !== 'all',
  );

  constructor() {
    // Key of the params last written or read: the two directions do not bounce back to each other.
    let synced = paramsKey(toProductsQueryParams(this.initial));

    effect(() => {
      const params = toProductsQueryParams(this.query());
      const key = paramsKey(params);
      if (key === synced) return;
      synced = key;
      untracked(() =>
        this.router.navigate([], { relativeTo: this.route, queryParams: params, replaceUrl: true }),
      );
    });

    // Back/forward, or a link to /products with other params (e.g. the menu entry).
    this.route.queryParams.pipe(takeUntilDestroyed()).subscribe((params) => {
      const state = parseProductsUrlState(params);
      const key = paramsKey(toProductsQueryParams(state));
      if (key === synced) return;
      synced = key;
      this.search.set(state.search);
      this.tab.set(state.tab);
      this.category.set(state.category);
      this.stock.set(state.stock);
      this.sort.set(state.sort);
      this.pageSize.set(state.pageSize);
      this.page.set(state.page);
    });
  }

  // ── Selection and bulk actions ──────────────────────────────────────
  protected readonly selected = signal(new Map<string, ProductSummary>());
  protected readonly selectedList = computed(() => [...this.selected().values()]);
  protected readonly exporting = signal(false);
  protected readonly busy = signal(false);
  protected readonly deleting = signal(false);

  private readonly pageItems = computed(() => this.result()?.items ?? []);
  protected readonly allOnPageSelected = computed(
    () => this.pageItems().length > 0 && this.pageItems().every((p) => this.selected().has(p.id)),
  );
  protected readonly someOnPageSelected = computed(
    () => !this.allOnPageSelected() && this.pageItems().some((p) => this.selected().has(p.id)),
  );

  protected toggle(product: ProductSummary): void {
    this.selected.update((map) => {
      const next = new Map(map);
      if (next.has(product.id)) next.delete(product.id);
      else next.set(product.id, product);
      return next;
    });
  }

  protected toggleAllOnPage(): void {
    const selectAll = !this.allOnPageSelected();
    this.selected.update((map) => {
      const next = new Map(map);
      for (const p of this.pageItems()) {
        if (selectAll) next.set(p.id, p);
        else next.delete(p.id);
      }
      return next;
    });
  }

  protected clearSelection(): void {
    this.selected.set(new Map());
  }

  /** Changes the status of the selected ones. */
  protected async setStatus(status: ProductStatus): Promise<void> {
    const ids = [...this.selected().keys()];
    this.busy.set(true);
    try {
      const result = await firstValueFrom(this.api.setStatusMany(ids, status));
      const n = result.done.length;
      const what = n === 1 ? 'product' : 'products';
      const text = { active: `set as active`, draft: `set as draft`, archived: `archived` }[status];
      const skipped = result.skipped.length;
      this.toast.success(
        `${n} ${what} ${text}.${skipped ? ` ${skipped} skipped: no longer in the catalog.` : ''}`,
      );
      this.clearSelection();
      this.products.reload();
    } catch (e) {
      this.toast.error(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected deleted(ids: string[]): void {
    this.deleting.set(false);
    this.toast.success(`${ids.length} ${ids.length === 1 ? 'product' : 'products'} deleted.`);
    this.clearSelection();
    this.products.reload();
  }

  // ── Interactions ───────────────────────────────────────────────────────
  protected toggleSort(field: ProductSortField): void {
    this.sort.update((s) =>
      s.field === field
        ? { field, direction: s.direction === 'asc' ? 'desc' : 'asc' }
        : { field, direction: field === 'name' ? 'asc' : 'desc' },
    );
  }

  protected setSortKey(key: string): void {
    const [field, direction] = key.split(':') as [ProductSortField, 'asc' | 'desc'];
    this.sort.set({ field, direction });
  }

  /** Click on the row: opens the product, unless it landed on a link, a checkbox or a button (which handle themselves). */
  protected openRow(event: MouseEvent, product: ProductSummary): void {
    if ((event.target as HTMLElement).closest('a, input, button, label')) return;
    void this.router.navigate(['/products', product.id], { state: this.linkState() });
  }

  /** Clears filters and search (status tabs included). */
  protected clearFilters(): void {
    this.search.set('');
    this.tab.set('all');
    this.category.set('all');
    this.stock.set('all');
  }

  // ── Texts ─────────────────────────────────────────────────────────────
  protected priceLabel(p: ProductSummary): string {
    return p.priceMin === p.priceMax
      ? formatPrice(p.priceMin)
      : `${formatPrice(p.priceMin)} – ${formatPrice(p.priceMax)}`;
  }

  /** "120 in stock · 6 variants"; "Out of stock" if there is nothing. */
  protected stockLabel(p: ProductSummary): string {
    if (p.stock === 0) return 'Out of stock';
    const variants = p.variantCount > 1 ? ` · ${p.variantCount} variants` : '';
    return `${p.stock} in stock${variants}`;
  }

  /** Which variants are doing badly, when the total is not enough to say. */
  protected stockNote(p: ProductSummary): string {
    const parts: string[] = [];
    if (p.stock > 0 && p.outVariants > 0) parts.push(`${p.outVariants} out of stock`);
    if (p.lowVariants > 0) parts.push(`${p.lowVariants} low`);
    return parts.join(', ');
  }

  protected stockTone(p: ProductSummary): string {
    return p.stock === 0 || p.lowVariants + p.outVariants > 0 ? 'text-bad' : 'text-ink-2';
  }


  protected async exportAll(): Promise<void> {
    this.exporting.set(true);
    try {
      const { page: _page, pageSize: _size, ...filters } = this.query();
      const rows = await firstValueFrom(this.api.export(filters));
      if (!rows.length) this.toast.show('No products to export with these filters.', 'info');
      else downloadCsv('emporia-products.csv', rows.map(toCsvRow));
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

function toCsvRow(p: ProductSummary) {
  return {
    sku: p.sku,
    name: p.name,
    category: p.category,
    status: p.status,
    variants: p.variantCount,
    stock: p.stock,
    price_min_eur: (p.priceMin / 100).toFixed(2),
    price_max_eur: (p.priceMax / 100).toFixed(2),
    units_sold: p.sold,
  };
}
