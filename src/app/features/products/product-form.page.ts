import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormField, FormRoot, form, maxLength, validate } from '@angular/forms/signals';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { errorMessage } from '../../core/api/api-error';
import { AccessService } from '../../core/auth/access.service';
import { HasUnsavedChanges } from '../../core/navigation/unsaved-changes.guard';
import { ApiError } from '../../core/mock/mock-response';
import { Dialog } from '../../shared/ui/dialog';
import { FieldError } from '../../shared/ui/field-error';
import { Icon } from '../../shared/ui/icon';
import { LoadError } from '../../shared/ui/load-error';
import { ToastService } from '../../shared/ui/toast.service';
import { formatPrice, inputToCents } from '../../shared/utils/money';
import { PaymentBadge } from '../orders/components/order-badges';
import { DeleteProductsDialog } from './components/delete-products-dialog';
import { ProductStatusBadge } from './components/product-badges';
import { ProductThumb } from './components/product-thumb';
import { ProductsApi } from './data-access/products.api';
import { PRODUCT_LIMITS, PRODUCT_STATUS_LABELS, ProductDetail, SKU_PATTERN } from './data-access/products.models';
import { validateOptionsAndVariants, validateProductInput } from './data-access/products.validation';
import {
  EMPTY_PRODUCT_FORM,
  OptionDraft,
  ProductFormModel,
  VariantRow,
  activeOptions,
  comboKey,
  effectiveSku,
  emptyRow,
  rowTitle,
  syncRows,
  toDrafts,
  toFormModel,
  toProductInput,
} from './product-form.utils';

const notFound = (e: unknown) =>
  (e instanceof ApiError || e instanceof HttpErrorResponse) && e.status === 404;

/**
 * Creates (`/products/new`) or edits (`/products/:id`) a product. Whoever has `products.write` sees the
 * form; the others get a read-only view with the same structure.
 */
@Component({
  selector: 'app-product-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'warnBeforeUnload($event)' },
  imports: [
    DatePipe,
    NgTemplateOutlet,
    RouterLink,
    FormRoot,
    FormField,
    FieldError,
    Dialog,
    Icon,
    LoadError,
    PaymentBadge,
    ProductThumb,
    ProductStatusBadge,
    DeleteProductsDialog,
  ],
  template: `
    <a
      routerLink="/products"
      [queryParams]="back"
      class="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"
    >
      <app-icon name="chevron-left" [size]="16" /> Back to products
    </a>

    @if (missing()) {
      <div class="card px-4 py-16 text-center">
        <app-icon name="search" [size]="28" class="text-muted" />
        <h1 class="mt-3 text-lg font-semibold">Product not found</h1>
        <p class="mt-1 text-sm text-muted">This product doesn't exist or was deleted.</p>
        <a routerLink="/products" [queryParams]="back" class="btn-secondary mt-4">Go to products</a>
      </div>
    } @else if (detail.error(); as err) {
      <app-load-error [message]="message(err)" (retry)="detail.reload()" />
    } @else if (!ready()) {
      <div class="space-y-6" aria-busy="true" aria-label="Loading product">
        <div class="h-9 w-64 animate-pulse rounded-md bg-surface-2"></div>
        <div class="grid gap-6 lg:grid-cols-3">
          <div class="h-72 animate-pulse rounded-xl bg-surface-2 lg:col-span-2"></div>
          <div class="h-72 animate-pulse rounded-xl bg-surface-2"></div>
        </div>
      </div>
    } @else if (editable()) {
      <!-- Form (those who can write) -->
      <form [formRoot]="productForm" id="product-form" novalidate>
        <header class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div class="flex items-center gap-3">
            @if (product(); as p) {
              <app-product-thumb [name]="p.name" [category]="p.category" size="lg" />
            }
            <div>
              <h1 class="text-2xl font-semibold tracking-tight">
                {{ creating() ? 'New product' : (product()?.name ?? 'Product') }}
              </h1>
              <p class="mt-1 text-sm text-muted">
                @if (product(); as p) {
                  {{ p.sku }} · Added {{ p.createdAt | date: 'MMM d, y' }}
                } @else {
                  Fill in the details, then add options if it comes in sizes or colors.
                }
              </p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            @if (!creating()) {
              <button type="button" class="btn-secondary text-bad" (click)="deleting.set(true)">
                <app-icon name="trash" [size]="16" /> Delete
              </button>
            }
            <button
              type="submit"
              class="btn-primary"
              [disabled]="productForm().submitting() || (!creating() && !dirty())"
              (click)="attempted.set(true)"
            >
              {{ productForm().submitting() ? 'Saving…' : creating() ? 'Create product' : 'Save changes' }}
            </button>
          </div>
        </header>

        @if (error(); as err) {
          <div
            class="mb-6 flex items-start gap-2 rounded-lg bg-bad-soft px-3.5 py-3 text-sm text-bad"
            role="alert"
          >
            <app-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />
            {{ err }}
          </div>
        }

        <div class="grid items-start gap-6 lg:grid-cols-3">
          <div class="space-y-6 lg:col-span-2">
            <section class="card" aria-labelledby="general-title">
              <div class="card-header"><h2 id="general-title" class="card-title">General</h2></div>
              <div class="space-y-5 p-5">
                <div>
                  <label class="label" for="product-name">Name</label>
                  <input
                    id="product-name"
                    class="input"
                    autocomplete="off"
                    [formField]="productForm.name"
                    [attr.aria-invalid]="productForm.name().touched() && productForm.name().invalid()"
                  />
                  <app-field-error [field]="productForm.name" />
                </div>
                <div>
                  <label class="label" for="product-description">Description (optional)</label>
                  <textarea
                    id="product-description"
                    rows="4"
                    class="input h-auto py-2"
                    [formField]="productForm.description"
                  ></textarea>
                  <app-field-error [field]="productForm.description" />
                </div>
              </div>
            </section>

            <section class="card" aria-labelledby="pricing-title">
              <div class="card-header"><h2 id="pricing-title" class="card-title">Pricing</h2></div>
              <div class="grid gap-5 p-5 sm:grid-cols-3">
                <div>
                  <label class="label" for="product-price">Price (EUR)</label>
                  <input
                    id="product-price"
                    class="input tabular"
                    inputmode="decimal"
                    autocomplete="off"
                    placeholder="0.00"
                    [formField]="productForm.price"
                    [attr.aria-invalid]="productForm.price().touched() && productForm.price().invalid()"
                  />
                  <app-field-error [field]="productForm.price" />
                </div>
                <div>
                  <label class="label" for="product-compare">Compare-at price (optional)</label>
                  <input
                    id="product-compare"
                    class="input tabular"
                    inputmode="decimal"
                    autocomplete="off"
                    placeholder="0.00"
                    [formField]="productForm.compareAtPrice"
                    [attr.aria-invalid]="
                      productForm.compareAtPrice().touched() && productForm.compareAtPrice().invalid()
                    "
                  />
                  <app-field-error [field]="productForm.compareAtPrice" />
                </div>
                <div>
                  <label class="label" for="product-cost">Cost per item (EUR)</label>
                  <input
                    id="product-cost"
                    class="input tabular"
                    inputmode="decimal"
                    autocomplete="off"
                    placeholder="0.00"
                    [formField]="productForm.cost"
                    [attr.aria-invalid]="productForm.cost().touched() && productForm.cost().invalid()"
                  />
                  <app-field-error [field]="productForm.cost" />
                </div>
              </div>
              <p
                class="tabular border-t border-line px-5 py-3 text-sm"
                [class]="margin() && margin()!.profit < 0 ? 'text-bad' : 'text-muted'"
                aria-live="polite"
              >
                @if (margin(); as m) {
                  Margin <b class="text-ink">{{ m.percent }}%</b> · Profit
                  <b class="text-ink">{{ price(m.profit) }}</b> per item
                } @else {
                  Enter a price and a cost to see the margin.
                }
              </p>
            </section>

            <section class="card" aria-labelledby="variants-title">
              <div class="card-header">
                <h2 id="variants-title" class="card-title">Options and variants</h2>
                @if (options().length < limits.options) {
                  <button type="button" class="btn-secondary h-8" (click)="addOption()">
                    <app-icon name="plus" [size]="14" /> Add option
                  </button>
                }
              </div>

              <div class="space-y-4 p-5">
                @for (o of options(); track o.id; let i = $index) {
                  <div class="rounded-lg border border-line p-4">
                    <div class="flex items-end gap-3">
                      <div class="min-w-0 flex-1">
                        <label class="label" [for]="'option-name-' + o.id">Option {{ i + 1 }} name</label>
                        <input
                          [id]="'option-name-' + o.id"
                          class="input"
                          autocomplete="off"
                          placeholder="Size, Color…"
                          [value]="o.name"
                          (input)="setOptionName(o.id, $any($event.target).value)"
                        />
                      </div>
                      <button
                        type="button"
                        class="btn-icon"
                        [attr.aria-label]="'Remove option ' + (o.name || i + 1)"
                        (click)="removeOption(o.id)"
                      >
                        <app-icon name="trash" [size]="16" />
                      </button>
                    </div>
                    <div class="mt-3">
                      <label class="label" [for]="'option-value-' + o.id">Values</label>
                      <div class="flex flex-wrap items-center gap-1.5">
                        @for (v of o.values; track v) {
                          <span class="badge bg-surface-2 py-1 pr-1 text-ink">
                            {{ v }}
                            <button
                              type="button"
                              class="grid size-5 cursor-pointer place-items-center rounded-full text-muted hover:bg-line hover:text-ink"
                              [attr.aria-label]="'Remove ' + v + ' from ' + (o.name || 'option ' + (i + 1))"
                              (click)="removeValue(o.id, v)"
                            >
                              <app-icon name="x" [size]="12" />
                            </button>
                          </span>
                        }
                        <input
                          [id]="'option-value-' + o.id"
                          class="input h-8 w-40"
                          autocomplete="off"
                          placeholder="Add value"
                          [attr.aria-describedby]="'option-values-hint-' + o.id"
                          [value]="o.draft"
                          (input)="setDraft(o.id, $any($event.target).value)"
                          (keydown)="valueKey($event, o.id)"
                          (blur)="addValue(o.id)"
                        />
                      </div>
                      <p class="mt-1.5 text-xs text-muted" [id]="'option-values-hint-' + o.id">
                        Type a value and press Enter or comma to add it.
                      </p>
                    </div>
                  </div>
                }

                @if (!options().length) {
                  <p class="text-sm text-muted">
                    No options: the product has a single variant. Add an option like Size or Color
                    to sell it in several versions.
                  </p>
                }
              </div>

              @if (!hasOptions()) {
                <div class="border-t border-line p-5 sm:max-w-xs">
                  <label class="label" for="single-stock">Stock (units)</label>
                  <input
                    id="single-stock"
                    class="input tabular"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="rows()[0]?.stock ?? '0'"
                    (input)="setRowField(0, 'stock', $any($event.target).value)"
                  />
                </div>
              } @else {
                <div class="border-t border-line">
                  <div
                    class="hidden gap-3 px-5 py-2.5 text-xs font-medium tracking-wide text-muted uppercase sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_7rem_6rem_2.25rem]"
                    aria-hidden="true"
                  >
                    <span>Variant</span><span>SKU</span><span>Price (EUR)</span><span>Stock</span><span></span>
                  </div>
                  <ul class="divide-y divide-line" aria-label="Variants">
                    @for (r of variantViews(); track r.key) {
                      <li
                        class="grid grid-cols-2 items-end gap-x-3 gap-y-3 px-5 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_7rem_6rem_2.25rem] sm:items-center"
                      >
                        <div class="col-span-2 flex min-w-0 items-center justify-between gap-2 sm:col-span-1 sm:contents">
                          <span class="min-w-0 truncate font-medium">{{ r.title }}</span>
                          <button
                            type="button"
                            class="btn-icon sm:order-last sm:justify-self-end"
                            [attr.aria-label]="'Remove ' + r.title"
                            (click)="removeRow(r.index)"
                          >
                            <app-icon name="x" [size]="16" />
                          </button>
                        </div>
                        <label class="col-span-2 block sm:col-span-1">
                          <span class="label sm:sr-only">SKU</span>
                          <input
                            class="input"
                            autocomplete="off"
                            [attr.aria-label]="'SKU for ' + r.title"
                            [value]="r.sku"
                            (input)="setRowField(r.index, 'sku', $any($event.target).value)"
                          />
                        </label>
                        <label class="block">
                          <span class="label sm:sr-only">Price (EUR)</span>
                          <input
                            class="input tabular"
                            inputmode="decimal"
                            autocomplete="off"
                            [attr.aria-label]="'Price for ' + r.title + ' (optional)'"
                            [attr.placeholder]="model().price || 'Same as product'"
                            [value]="r.price"
                            (input)="setRowField(r.index, 'price', $any($event.target).value)"
                          />
                        </label>
                        <label class="block">
                          <span class="label sm:sr-only">Stock</span>
                          <input
                            class="input tabular"
                            inputmode="numeric"
                            autocomplete="off"
                            [attr.aria-label]="'Stock for ' + r.title"
                            [value]="r.stock"
                            (input)="setRowField(r.index, 'stock', $any($event.target).value)"
                          />
                        </label>
                      </li>
                    } @empty {
                      <li class="px-5 py-6 text-sm text-muted">
                        No variants left. Restore the removed ones or add more option values.
                      </li>
                    }
                  </ul>
                  <div class="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3 text-sm text-muted">
                    <span class="tabular">
                      {{ rows().length }} {{ rows().length === 1 ? 'variant' : 'variants' }} ·
                      {{ totalStock() }} units
                    </span>
                    @if (removed().size) {
                      <button type="button" class="btn-ghost h-8" (click)="restoreRemoved()">
                        Restore {{ removed().size }} removed
                      </button>
                    }
                  </div>
                </div>
              }

              @if (attempted() && variantsProblem(); as problem) {
                <p class="field-error px-5 pb-4" role="alert">{{ problem }}</p>
              }
            </section>
          </div>

          <div class="space-y-6">
            <section class="card" aria-labelledby="org-title">
              <div class="card-header"><h2 id="org-title" class="card-title">Organization</h2></div>
              <div class="space-y-5 p-5">
                <div>
                  <label class="label" for="product-status">Status</label>
                  <select id="product-status" class="input" [formField]="productForm.status">
                    @for (s of statuses; track s.value) {
                      <option [value]="s.value">{{ s.label }}</option>
                    }
                  </select>
                  <p class="mt-1.5 text-xs text-muted">Only active products are for sale.</p>
                </div>
                <div>
                  <label class="label" for="product-category">Category</label>
                  <select
                    id="product-category"
                    class="input"
                    [formField]="productForm.category"
                    [attr.aria-invalid]="productForm.category().touched() && productForm.category().invalid()"
                  >
                    <option value="">Select a category</option>
                    @for (c of categories.value() ?? []; track c) {
                      <option [value]="c">{{ c }}</option>
                    }
                  </select>
                  <app-field-error [field]="productForm.category" />
                </div>
                <div>
                  <label class="label" for="product-sku">SKU</label>
                  <input
                    id="product-sku"
                    class="input"
                    autocomplete="off"
                    placeholder="TEE-001"
                    [formField]="productForm.sku"
                    [attr.aria-invalid]="productForm.sku().touched() && productForm.sku().invalid()"
                  />
                  <app-field-error [field]="productForm.sku" />
                  <p class="mt-1.5 text-xs text-muted">The variants' SKUs start from this one.</p>
                </div>
              </div>
            </section>

            <ng-container *ngTemplateOutlet="salesCard" />
          </div>
        </div>
      </form>
    } @else if (product(); as p) {
      <!-- Read-only (staff, viewer) -->
      <header class="mb-6 flex items-center gap-3">
        <app-product-thumb [name]="p.name" [category]="p.category" size="lg" />
        <div>
          <div class="flex flex-wrap items-center gap-3">
            <h1 class="text-2xl font-semibold tracking-tight">{{ p.name }}</h1>
            <app-product-status-badge [status]="p.status" />
          </div>
          <p class="mt-1 text-sm text-muted">{{ p.sku }} · {{ p.category }}</p>
        </div>
      </header>

      <div class="mb-6 rounded-lg bg-surface-2 px-4 py-3 text-sm text-ink-2">
        <p class="flex items-center gap-2">
          <app-icon name="lock" [size]="14" class="shrink-0 text-muted" />
          Only Owners and Admins can edit products.
        </p>
      </div>

      <div class="grid items-start gap-6 lg:grid-cols-3">
        <div class="space-y-6 lg:col-span-2">
          <section class="card" aria-labelledby="ro-general-title">
            <div class="card-header"><h2 id="ro-general-title" class="card-title">General</h2></div>
            <dl class="space-y-3 p-5 text-sm">
              <div>
                <dt class="text-muted">Description</dt>
                <dd class="mt-0.5 whitespace-pre-line">{{ p.description || 'No description.' }}</dd>
              </div>
              <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <dt class="text-muted">Price</dt>
                  <dd class="tabular font-medium">{{ price(p.price) }}</dd>
                </div>
                <div>
                  <dt class="text-muted">Compare-at</dt>
                  <dd class="tabular">{{ p.compareAtPrice === null ? '–' : price(p.compareAtPrice) }}</dd>
                </div>
                <div>
                  <dt class="text-muted">Cost</dt>
                  <dd class="tabular">{{ price(p.cost) }}</dd>
                </div>
                <div>
                  <dt class="text-muted">Added</dt>
                  <dd>{{ p.createdAt | date: 'MMM d, y' }}</dd>
                </div>
              </div>
            </dl>
          </section>

          <section class="card" aria-labelledby="ro-variants-title">
            <div class="card-header">
              <h2 id="ro-variants-title" class="card-title">Variants</h2>
              <span class="tabular text-sm text-muted">{{ p.variants.length }}</span>
            </div>
            <ul class="divide-y divide-line" aria-label="Variants">
              @for (v of p.variants; track v.sku) {
                <li class="flex items-start justify-between gap-4 px-5 py-3.5">
                  <div class="min-w-0">
                    <p class="font-medium">{{ v.title }}</p>
                    <p class="truncate text-sm text-muted">{{ v.sku }}</p>
                  </div>
                  <div class="shrink-0 text-right">
                    <p class="tabular font-medium">{{ price(v.price ?? p.price) }}</p>
                    <p class="tabular text-xs" [class]="v.stock === 0 ? 'text-bad' : 'text-muted'">
                      {{ v.stock }} in stock
                    </p>
                  </div>
                </li>
              }
            </ul>
          </section>
        </div>

        <ng-container *ngTemplateOutlet="salesCard" />
      </div>
    }

    <ng-template #salesCard>
      @if (product(); as p) {
        <section class="card" aria-labelledby="sales-title">
          <div class="card-header">
            <h2 id="sales-title" class="card-title">Sales</h2>
            <!-- Also for those who cannot edit the product: staff correct the stock from Inventory. -->
            <a routerLink="/inventory" [queryParams]="{ product: p.id }" class="btn-secondary h-8">
              <app-icon name="warehouse" [size]="14" /> Manage stock
            </a>
          </div>
          <dl class="tabular grid grid-cols-2 gap-4 p-5 text-sm">
            <div>
              <dt class="text-muted">Units sold</dt>
              <dd class="mt-0.5 text-xl font-semibold">{{ p.stats.unitsSold }}</dd>
            </div>
            <div>
              <dt class="text-muted">Revenue</dt>
              <dd class="mt-0.5 text-xl font-semibold">{{ price(p.stats.revenue) }}</dd>
            </div>
          </dl>
          <div class="border-t border-line">
            <h3 class="px-5 pt-4 pb-2 text-xs font-medium tracking-wide text-muted uppercase">Latest orders</h3>
            <ul class="divide-y divide-line" aria-label="Latest orders">
              @for (o of p.stats.recentOrders; track o.id) {
                <li class="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                  <span class="min-w-0">
                    <a [routerLink]="['/orders', o.id]" class="font-medium hover:underline">#{{ o.number }}</a>
                    <span class="block text-xs text-muted">
                      {{ o.createdAt | date: 'MMM d, y' }} · {{ o.quantity }}
                      {{ o.quantity === 1 ? 'unit' : 'units' }}
                    </span>
                  </span>
                  <app-payment-badge [status]="o.paymentStatus" />
                </li>
              } @empty {
                <li class="px-5 py-4 text-sm text-muted">No orders yet.</li>
              }
            </ul>
            @if (p.stats.ordersCount > p.stats.recentOrders.length) {
              <p class="border-t border-line px-5 py-3 text-xs text-muted">
                {{ p.stats.ordersCount }} orders in total.
              </p>
            }
          </div>
        </section>
      }
    </ng-template>

    @if (deleting() && product(); as p) {
      <app-delete-products-dialog
        [products]="[{ id: p.id, name: p.name }]"
        [ordersCount]="p.stats.ordersCount"
        (deleted)="deleted()"
        (closed)="deleting.set(false)"
      />
    }

    @if (leaveAsk()) {
      <app-dialog title="Discard unsaved changes?" (closed)="answerLeave(false)">
        <p>You have changes that haven't been saved. If you leave now they will be lost.</p>
        <ng-container dialog-actions>
          <button type="button" class="btn-ghost" (click)="answerLeave(false)">Keep editing</button>
          <button type="button" class="btn-danger" (click)="answerLeave(true)">Discard changes</button>
        </ng-container>
      </app-dialog>
    }
  `,
})
export class ProductFormPage implements HasUnsavedChanges {
  private readonly api = inject(ProductsApi);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly access = inject(AccessService);

  protected readonly price = formatPrice;
  protected readonly message = errorMessage;
  protected readonly limits = PRODUCT_LIMITS;
  protected readonly statuses = (Object.entries(PRODUCT_STATUS_LABELS) as ['active' | 'draft' | 'archived', string][]).map(
    ([value, label]) => ({ value, label }),
  );

  /** Filters of the list we came from (passed in the navigation state, which survives a reload). */
  protected readonly back: Params =
    (inject(Router).getCurrentNavigation()?.extras.state ?? history.state)?.['productsQuery'] ?? {};

  private readonly id = toSignal(this.route.paramMap.pipe(map((p) => p.get('id') ?? '')), {
    initialValue: this.route.snapshot.paramMap.get('id') ?? '',
  });
  protected readonly creating = computed(() => !this.id());
  private readonly canWrite = computed(() => this.access.can('products.write'));
  protected readonly editable = computed(() => this.canWrite());

  protected readonly categories = rxResource({ stream: () => this.api.categories() });
  protected readonly detail = rxResource({
    params: () => this.id() || undefined,
    stream: ({ params }) => this.api.get(params),
  });
  protected readonly missing = computed(() => notFound(this.detail.error()));

  /** The product shown: the loaded one, then the one returned by the save. */
  protected readonly product = linkedSignal<ProductDetail | undefined, ProductDetail | undefined>({
    source: () => (this.detail.hasValue() ? this.detail.value() : undefined),
    computation: (next) => next,
  });
  protected readonly ready = computed(() => this.creating() || !!this.product());

  // ── Form ──────────────────────────────────────────────────────────────
  protected readonly model = linkedSignal<ProductDetail | undefined, ProductFormModel>({
    source: this.product,
    computation: (p) => (p ? toFormModel(p) : { ...EMPTY_PRODUCT_FORM }),
  });

  protected readonly productForm = form(
    this.model,
    (f) => {
      validate(f.name, ({ value }) =>
        value().trim() ? undefined : { kind: 'required', message: 'Enter a product name' },
      );
      maxLength(f.name, PRODUCT_LIMITS.nameMax, { message: `Use at most ${PRODUCT_LIMITS.nameMax} characters` });
      maxLength(f.description, PRODUCT_LIMITS.descriptionMax, {
        message: `Use at most ${PRODUCT_LIMITS.descriptionMax} characters`,
      });
      validate(f.category, ({ value }) => (value() ? undefined : { kind: 'required', message: 'Choose a category' }));
      validate(f.price, ({ value }) => {
        const cents = inputToCents(value());
        return Number.isNaN(cents) || cents <= 0
          ? { kind: 'price', message: 'Enter a price greater than zero' }
          : undefined;
      });
      validate(f.compareAtPrice, ({ value }) => {
        if (!value().trim()) return undefined;
        const cents = inputToCents(value());
        if (Number.isNaN(cents)) return { kind: 'compare', message: 'Enter an amount like 49.90' };
        const price = inputToCents(this.model().price);
        return !Number.isNaN(price) && cents <= price
          ? { kind: 'compare', message: 'The compare-at price must be greater than the price' }
          : undefined;
      });
      validate(f.cost, ({ value }) =>
        Number.isNaN(inputToCents(value()))
          ? { kind: 'cost', message: 'Enter an amount like 12.50 (0 if none)' }
          : undefined,
      );
      validate(f.sku, ({ value }) => {
        const sku = value().trim();
        if (!sku) return { kind: 'required', message: 'Enter the SKU' };
        return sku.length > PRODUCT_LIMITS.skuMax || !SKU_PATTERN.test(sku)
          ? { kind: 'sku', message: 'Use letters, numbers, dots, dashes or underscores' }
          : undefined;
      });
    },
    {
      submission: {
        action: async (f) => {
          this.error.set(null);
          const input = toProductInput(this.model(), this.options(), this.rows());
          const problem = validateProductInput(input, this.categories.value() ?? []);
          if (problem) {
            this.attempted.set(true);
            this.error.set(problem);
            return undefined;
          }
          try {
            const id = this.product()?.id;
            const saved = await firstValueFrom(id ? this.api.update(id, input) : this.api.create(input));
            this.saved = true;
            if (id) {
              this.product.set(saved);
              f().reset(toFormModel(saved));
              this.attempted.set(false);
              this.toast.success('Product saved.');
            } else {
              this.toast.success(`Product ${saved.name} created.`);
              await this.router.navigate(['/products', saved.id], { replaceUrl: true });
            }
          } catch (e) {
            this.error.set(errorMessage(e));
          }
          return undefined;
        },
      },
    },
  );

  protected readonly error = signal<string | null>(null);
  /** After the first save attempt the variant errors are shown. */
  protected readonly attempted = signal(false);

  /** Margin on the price and profit per unit, in real time. */
  protected readonly margin = computed(() => {
    const price = inputToCents(this.model().price);
    const cost = inputToCents(this.model().cost);
    if (Number.isNaN(price) || Number.isNaN(cost) || price <= 0) return null;
    const profit = price - cost;
    return { profit, percent: Math.round((profit / price) * 1000) / 10 };
  });

  // ── Options and variants ────────────────────────────────────────────────
  private nextOptionId = 1;
  private readonly drafts = computed(() => {
    const p = this.product();
    return p ? toDrafts(p) : { options: [] as OptionDraft[], rows: [emptyRow()] };
  });
  protected readonly options = linkedSignal<{ options: OptionDraft[] }, OptionDraft[]>({
    source: this.drafts,
    computation: (d) => d.options,
  });
  protected readonly rows = linkedSignal<{ rows: VariantRow[] }, VariantRow[]>({
    source: this.drafts,
    computation: (d) => d.rows,
  });
  /** Combinations removed by hand: they are not regenerated until restored. */
  protected readonly removed = linkedSignal<unknown, Set<string>>({
    source: this.drafts,
    computation: () => new Set<string>(),
  });

  protected readonly hasOptions = computed(() => activeOptions(this.options()).length > 0);
  protected readonly totalStock = computed(() =>
    this.rows().reduce((sum, r) => sum + (Number.parseInt(r.stock, 10) || 0), 0),
  );
  protected readonly variantViews = computed(() => {
    const options = this.options();
    const active = activeOptions(options);
    const base = this.model().sku;
    return this.rows().map((row, index) => ({
      index,
      key: comboKey(active, row.values),
      title: rowTitle(options, row),
      sku: effectiveSku(base, options, row),
      price: row.price,
      stock: row.stock,
    }));
  });

  /** First problem in the options or variants, with the same rules as the server. */
  protected readonly variantsProblem = computed(() =>
    validateOptionsAndVariants(toProductInput(this.model(), this.options(), this.rows())),
  );

  private resync(options: OptionDraft[], removed: Set<string> = this.removed()): void {
    this.options.set(options);
    this.removed.set(removed);
    this.rows.set(syncRows(options, this.rows(), removed));
  }

  protected addOption(): void {
    const id = `n${this.nextOptionId++}`;
    this.options.update((list) => [...list, { id, name: '', values: [], draft: '' }]);
  }

  protected removeOption(id: string): void {
    this.resync(this.options().filter((o) => o.id !== id), new Set());
  }

  protected setOptionName(id: string, name: string): void {
    this.options.update((list) => list.map((o) => (o.id === id ? { ...o, name } : o)));
  }

  protected setDraft(id: string, draft: string): void {
    this.options.update((list) => list.map((o) => (o.id === id ? { ...o, draft } : o)));
  }

  protected valueKey(event: KeyboardEvent, id: string): void {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      this.addValue(id);
    }
  }

  /** Adds the typed value (no duplicates, ignoring case). */
  protected addValue(id: string): void {
    const option = this.options().find((o) => o.id === id);
    const value = option?.draft.trim();
    if (!option || !value) return;
    const exists = option.values.some((v) => v.toLowerCase() === value.toLowerCase());
    if (!exists && option.values.length < PRODUCT_LIMITS.valuesPerOption) {
      this.resync(
        this.options().map((o) => (o.id === id ? { ...o, values: [...o.values, value.slice(0, PRODUCT_LIMITS.optionValueMax)], draft: '' } : o)),
      );
    } else {
      this.setDraft(id, '');
    }
  }

  protected removeValue(id: string, value: string): void {
    this.resync(this.options().map((o) => (o.id === id ? { ...o, values: o.values.filter((v) => v !== value) } : o)));
  }

  protected setRowField(index: number, field: 'sku' | 'price' | 'stock', value: string): void {
    this.rows.update((rows) => rows.map((r, i) => (i === index ? { ...r, [field]: value } : r)));
  }

  protected removeRow(index: number): void {
    const active = activeOptions(this.options());
    const row = this.rows()[index];
    this.removed.update((set) => new Set([...set, comboKey(active, row.values)]));
    this.rows.update((rows) => rows.filter((_, i) => i !== index));
  }

  protected restoreRemoved(): void {
    this.resync(this.options(), new Set());
  }

  // ── Unsaved changes ─────────────────────────────────────────────
  private saved = false;
  /** Options and variants as they were at the start, to know whether they changed. */
  private readonly baseline = linkedSignal<unknown, string>({
    source: this.drafts,
    computation: () => untracked(() => this.draftsKey()),
  });
  private readonly draftsKey = computed(() => JSON.stringify([this.options(), this.rows()]));
  protected readonly dirty = computed(() => this.productForm().dirty() || this.draftsKey() !== this.baseline());

  protected readonly deleting = signal(false);
  protected readonly leaveAsk = signal<((ok: boolean) => void) | null>(null);

  canLeave(): boolean | Promise<boolean> {
    if (this.saved || !this.canWrite() || !this.dirty()) return true;
    return new Promise<boolean>((resolve) => this.leaveAsk.set(resolve));
  }

  protected answerLeave(ok: boolean): void {
    this.leaveAsk()?.(ok);
    this.leaveAsk.set(null);
  }

  protected warnBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.saved && this.canWrite() && this.dirty()) event.preventDefault();
  }

  protected deleted(): void {
    this.deleting.set(false);
    this.saved = true;
    this.toast.success(`${this.product()?.name ?? 'Product'} deleted.`);
    void this.router.navigate(['/products'], { queryParams: this.back });
  }
}
