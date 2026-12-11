import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal, untracked } from '@angular/core';
import { rxResource, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormField, FormRoot, form, validate } from '@angular/forms/signals';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged, firstValueFrom, map, of } from 'rxjs';
import { errorMessage } from '../../core/api/api-error';
import { AccessService } from '../../core/auth/access.service';
import { ApiError } from '../../core/mock/mock-response';
import { HasUnsavedChanges } from '../../core/navigation/unsaved-changes.guard';
import { Dialog } from '../../shared/ui/dialog';
import { FieldError } from '../../shared/ui/field-error';
import { Icon } from '../../shared/ui/icon';
import { LoadError } from '../../shared/ui/load-error';
import { ToastService } from '../../shared/ui/toast.service';
import { formatPrice, inputToCents } from '../../shared/utils/money';
import { PaymentBadge } from '../orders/components/order-badges';
import { DeleteDiscountsDialog } from './components/delete-discounts-dialog';
import { DiscountCode, DiscountStatusBadge } from './components/discount-badges';
import { DiscountsApi } from './data-access/discounts.api';
import {
  DISCOUNT_LIMITS,
  DISCOUNT_TYPE_LABELS,
  DiscountDetail,
  DiscountProductOption,
  DiscountScopeKind,
  DiscountType,
  describeDiscount,
  discountConditions,
  discountPeriod,
  discountValueLabel,
} from './data-access/discounts.models';
import { generateCode, normalizeCode, validateCode, validateDiscountInput } from './data-access/discounts.validation';
import {
  DiscountFormModel,
  MinimumKind,
  emptyFormModel,
  parseWhole,
  toDescription,
  toDiscountInput,
  toFormModel,
} from './discount-form.utils';

const notFound = (e: unknown) => (e instanceof ApiError || e instanceof HttpErrorResponse) && e.status === 404;

/**
 * Creates (`/discounts/new`) or edits (`/discounts/:id`, the id is the code) a discount code. Whoever has
 * `discounts.manage` sees the form; the others get a read-only view with statistics and latest orders.
 */
@Component({
  selector: 'app-discount-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'warnBeforeUnload($event)' },
  imports: [
    DatePipe,
    RouterLink,
    FormRoot,
    FormField,
    FieldError,
    Dialog,
    Icon,
    LoadError,
    PaymentBadge,
    DiscountCode,
    DiscountStatusBadge,
    DeleteDiscountsDialog,
  ],
  template: `
    <a
      routerLink="/discounts"
      [queryParams]="back"
      class="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"
    >
      <app-icon name="chevron-left" [size]="16" /> Back to discounts
    </a>

    @if (missing()) {
      <div class="card px-4 py-16 text-center">
        <app-icon name="search" [size]="28" class="text-muted" />
        <h1 class="mt-3 text-lg font-semibold">Discount code not found</h1>
        <p class="mt-1 text-sm text-muted">This code doesn't exist or was deleted.</p>
        <a routerLink="/discounts" [queryParams]="back" class="btn-secondary mt-4">Go to discounts</a>
      </div>
    } @else if (detail.error(); as err) {
      <app-load-error [message]="message(err)" (retry)="detail.reload()" />
    } @else if (!ready()) {
      <div class="space-y-6" aria-busy="true" aria-label="Loading discount">
        <div class="h-9 w-64 animate-pulse rounded-md bg-surface-2"></div>
        <div class="grid gap-6 lg:grid-cols-3">
          <div class="h-72 animate-pulse rounded-xl bg-surface-2 lg:col-span-2"></div>
          <div class="h-72 animate-pulse rounded-xl bg-surface-2"></div>
        </div>
      </div>
    } @else {
      <form [formRoot]="discountForm" id="discount-form" novalidate>
        <header class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            @if (discount(); as d) {
              <div class="flex flex-wrap items-center gap-3">
                <h1 class="font-mono text-2xl font-semibold tracking-tight">{{ d.code }}</h1>
                <app-discount-status-badge [status]="d.status" />
              </div>
              <p class="mt-1 text-sm text-muted">{{ savedSummary() }}</p>
            } @else {
              <h1 class="text-2xl font-semibold tracking-tight">New discount</h1>
              <p class="mt-1 text-sm text-muted">Set the code, what it gives and when it can be used.</p>
            }
          </div>
          @if (editable()) {
            <div class="flex flex-wrap items-center gap-2">
              @if (discount(); as d) {
                <button type="button" class="btn-secondary" [disabled]="toggling() || dirty()"
                  [title]="dirty() ? 'Save or discard your changes first' : ''"
                  (click)="toggleDisabled()"
                >
                  {{ d.disabled ? 'Enable' : 'Disable' }}
                </button>
                <button type="button" class="btn-secondary text-bad" (click)="deleting.set(true)">
                  <app-icon name="trash" [size]="16" /> Delete
                </button>
              }
              <button
                type="submit"
                class="btn-primary"
                [disabled]="discountForm().submitting() || (!creating() && !dirty())"
                (click)="attempted.set(true)"
              >
                {{ discountForm().submitting() ? 'Saving…' : creating() ? 'Create discount' : 'Save changes' }}
              </button>
            </div>
          }
        </header>

        @if (!editable()) {
          <div class="mb-6 rounded-lg bg-surface-2 px-4 py-3 text-sm text-ink-2">
            <p class="flex items-center gap-2">
              <app-icon name="lock" [size]="14" class="shrink-0 text-muted" />
              Only Owners and Admins can manage discounts.
            </p>
          </div>
        }

        @if (error(); as err) {
          <div class="mb-6 flex items-start gap-2 rounded-lg bg-bad-soft px-3.5 py-3 text-sm text-bad" role="alert">
            <app-icon name="circle-alert" [size]="16" class="mt-0.5 shrink-0" />
            {{ err }}
          </div>
        }

        @if (discount(); as d) {
          <section class="mb-6 grid gap-4 sm:grid-cols-3" aria-label="Discount statistics">
            <div class="card p-5">
              <p class="text-sm font-medium text-ink-2">Uses</p>
              <p class="tabular mt-2 text-2xl font-semibold">
                {{ d.usageCount }}@if (d.usageLimit) {
                  <span class="text-base font-normal text-muted"> / {{ d.usageLimit }}</span>
                }
              </p>
              @if (d.usageLimit) {
                <div
                  class="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2"
                  role="progressbar"
                  aria-label="Usage"
                  aria-valuemin="0"
                  [attr.aria-valuemax]="d.usageLimit"
                  [attr.aria-valuenow]="d.usageCount"
                >
                  <div class="h-full rounded-full bg-accent" [style.width.%]="usagePercent(d)"></div>
                </div>
              } @else {
                <p class="mt-3 text-xs text-muted">No limit</p>
              }
            </div>
            <div class="card p-5">
              <p class="text-sm font-medium text-ink-2">Revenue</p>
              <p class="tabular mt-2 text-2xl font-semibold">{{ price(d.revenue) }}</p>
              <p class="mt-3 text-xs text-muted">From paid and fulfilled orders, minus refunds.</p>
            </div>
            <div class="card p-5">
              <p class="text-sm font-medium text-ink-2">Discount given</p>
              <p class="tabular mt-2 text-2xl font-semibold">
                {{ d.type === 'free_shipping' ? '–' : price(d.discountTotal) }}
              </p>
              <p class="mt-3 text-xs text-muted">
                {{ d.type === 'free_shipping' ? 'Free shipping takes nothing off the price.' : 'Taken off the same orders.' }}
              </p>
            </div>
          </section>
        }

        <div class="grid items-start gap-6 lg:grid-cols-3">
          <div class="space-y-6 lg:col-span-2">
            @if (editable()) {
              <section class="card" aria-labelledby="code-title">
                <div class="card-header"><h2 id="code-title" class="card-title">Code</h2></div>
                <div class="p-5">
                  <label class="label" for="discount-code">Discount code</label>
                  <div class="flex gap-2">
                    <input
                      id="discount-code"
                      class="input font-mono uppercase"
                      autocomplete="off"
                      autocapitalize="characters"
                      spellcheck="false"
                      [readOnly]="!creating()"
                      [value]="model().code"
                      (input)="setCode($any($event.target))"
                      (blur)="discountForm.code().markAsTouched()"
                      [attr.aria-invalid]="discountForm.code().touched() && discountForm.code().invalid()"
                    />
                    @if (creating()) {
                      <button type="button" class="btn-secondary shrink-0" (click)="generate()">
                        <app-icon name="sparkles" [size]="16" /> Generate
                      </button>
                    }
                  </div>
                  <app-field-error [field]="discountForm.code" />
                  <p class="mt-1.5 text-xs text-muted">
                    {{ creating() ? 'Capital letters, numbers and dashes. Customers type it at checkout.' : "A code can't be renamed once it exists." }}
                  </p>
                </div>
              </section>

              <section class="card" aria-labelledby="value-title">
                <div class="card-header"><h2 id="value-title" class="card-title">Discount</h2></div>
                <div class="space-y-5 p-5">
                  <fieldset>
                    <legend class="label">Type</legend>
                    <div class="flex flex-wrap gap-x-6 gap-y-2">
                      @for (t of types; track t.value) {
                        <label class="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
                          <input
                            type="radio"
                            name="discount-type"
                            class="size-4 accent-[var(--app-accent)]"
                            [value]="t.value"
                            [checked]="model().type === t.value"
                            (change)="setType(t.value)"
                          />
                          {{ t.label }}
                        </label>
                      }
                    </div>
                  </fieldset>
                  @if (model().type !== 'free_shipping') {
                    <div class="sm:max-w-xs">
                      <label class="label" for="discount-value">
                        {{ model().type === 'percent' ? 'Percentage off' : 'Amount off (EUR)' }}
                      </label>
                      <input
                        id="discount-value"
                        class="input tabular"
                        inputmode="decimal"
                        autocomplete="off"
                        [placeholder]="model().type === 'percent' ? '15' : '10.00'"
                        [formField]="discountForm.value"
                        [attr.aria-invalid]="discountForm.value().touched() && discountForm.value().invalid()"
                      />
                      <app-field-error [field]="discountForm.value" />
                    </div>
                  } @else {
                    <p class="text-sm text-muted">The shipping cost is removed from the order. Nothing else changes.</p>
                  }
                </div>
              </section>

              @if (model().type !== 'free_shipping') {
                <section class="card" aria-labelledby="applies-title">
                  <div class="card-header"><h2 id="applies-title" class="card-title">Applies to</h2></div>
                  <div class="space-y-4 p-5">
                    <fieldset>
                      <legend class="sr-only">Applies to</legend>
                      <div class="flex flex-wrap gap-x-6 gap-y-2">
                        @for (s of scopes; track s.value) {
                          <label class="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
                            <input
                              type="radio"
                              name="discount-scope"
                              class="size-4 accent-[var(--app-accent)]"
                              [value]="s.value"
                              [checked]="model().scope === s.value"
                              (change)="patch({ scope: s.value })"
                            />
                            {{ s.label }}
                          </label>
                        }
                      </div>
                    </fieldset>

                    @if (model().scope === 'categories') {
                      <fieldset>
                        <legend class="label">Categories</legend>
                        <div class="grid gap-2 sm:grid-cols-2">
                          @for (c of categories.value() ?? []; track c) {
                            <label class="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
                              <input
                                type="checkbox"
                                class="checkbox"
                                [checked]="model().categories.includes(c)"
                                (change)="toggleCategory(c)"
                              />
                              {{ c }}
                            </label>
                          }
                        </div>
                      </fieldset>
                    }

                    @if (model().scope === 'products') {
                      <div>
                        <label class="label" for="discount-product-search">Products</label>
                        <input
                          id="discount-product-search"
                          type="search"
                          class="input"
                          autocomplete="off"
                          placeholder="Search by name or SKU…"
                          [value]="productSearch()"
                          (input)="productSearch.set($any($event.target).value)"
                        />
                        @if (productResults().length) {
                          <ul class="mt-2 divide-y divide-line rounded-lg border border-line" aria-label="Matching products">
                            @for (p of productResults(); track p.id) {
                              <li class="flex items-center justify-between gap-3 px-3 py-2">
                                <span class="min-w-0">
                                  <span class="block truncate text-sm font-medium text-ink">{{ p.name }}</span>
                                  <span class="block text-xs text-muted">{{ p.sku }} · {{ p.category }}</span>
                                </span>
                                <button
                                  type="button"
                                  class="btn-secondary h-8 shrink-0"
                                  [attr.aria-label]="'Add ' + p.name"
                                  (click)="addProduct(p)"
                                >
                                  Add
                                </button>
                              </li>
                            }
                          </ul>
                        } @else if (productSearch().trim() && !products.isLoading()) {
                          <p class="mt-2 text-sm text-muted">No products match "{{ productSearch().trim() }}".</p>
                        }
                        @if (model().products.length) {
                          <ul class="mt-3 flex flex-wrap gap-1.5" aria-label="Selected products">
                            @for (p of model().products; track p.id) {
                              <li class="badge bg-surface-2 py-1 pr-1 text-ink">
                                {{ p.name }}
                                <button
                                  type="button"
                                  class="grid size-5 cursor-pointer place-items-center rounded-full text-muted hover:bg-line hover:text-ink"
                                  [attr.aria-label]="'Remove ' + p.name"
                                  (click)="removeProduct(p.id)"
                                >
                                  <app-icon name="x" [size]="12" />
                                </button>
                              </li>
                            }
                          </ul>
                        }
                      </div>
                    }

                    @if (scopeProblem(); as problem) {
                      @if (attempted()) {
                        <p class="field-error" role="alert">{{ problem }}</p>
                      }
                    }
                  </div>
                </section>
              }

              <section class="card" aria-labelledby="min-title">
                <div class="card-header"><h2 id="min-title" class="card-title">Minimum requirement</h2></div>
                <div class="space-y-4 p-5">
                  <fieldset>
                    <legend class="sr-only">Minimum requirement</legend>
                    <div class="flex flex-wrap gap-x-6 gap-y-2">
                      @for (m of minimums; track m.value) {
                        <label class="flex cursor-pointer items-center gap-2.5 text-sm text-ink">
                          <input
                            type="radio"
                            name="discount-minimum"
                            class="size-4 accent-[var(--app-accent)]"
                            [value]="m.value"
                            [checked]="model().minKind === m.value"
                            (change)="patch({ minKind: m.value, minValue: '' })"
                          />
                          {{ m.label }}
                        </label>
                      }
                    </div>
                  </fieldset>
                  @if (model().minKind !== 'none') {
                    <div class="sm:max-w-xs">
                      <label class="label" for="discount-min">
                        {{ model().minKind === 'amount' ? 'Minimum order amount (EUR)' : 'Minimum number of items' }}
                      </label>
                      <input
                        id="discount-min"
                        class="input tabular"
                        inputmode="decimal"
                        autocomplete="off"
                        [placeholder]="model().minKind === 'amount' ? '50.00' : '3'"
                        [formField]="discountForm.minValue"
                        [attr.aria-invalid]="discountForm.minValue().touched() && discountForm.minValue().invalid()"
                      />
                      <app-field-error [field]="discountForm.minValue" />
                    </div>
                  }
                </div>
              </section>

              <section class="card" aria-labelledby="limits-title">
                <div class="card-header"><h2 id="limits-title" class="card-title">Usage limits</h2></div>
                <div class="space-y-4 p-5">
                  <div class="sm:max-w-xs">
                    <label class="label" for="discount-limit">Total number of uses (optional)</label>
                    <input
                      id="discount-limit"
                      class="input tabular"
                      inputmode="numeric"
                      autocomplete="off"
                      placeholder="Unlimited"
                      [formField]="discountForm.usageLimit"
                      [attr.aria-invalid]="discountForm.usageLimit().touched() && discountForm.usageLimit().invalid()"
                    />
                    <app-field-error [field]="discountForm.usageLimit" />
                  </div>
                  <label class="flex cursor-pointer items-center justify-between gap-6" for="discount-once">
                    <span>
                      <span class="block text-sm font-medium text-ink">Once per customer</span>
                      <span class="block text-xs text-muted">Each customer can use the code on one order only.</span>
                    </span>
                    <input id="discount-once" type="checkbox" class="switch" [formField]="discountForm.oncePerCustomer" />
                  </label>
                </div>
              </section>

              <section class="card" aria-labelledby="dates-title">
                <div class="card-header"><h2 id="dates-title" class="card-title">Active dates</h2></div>
                <div class="grid gap-5 p-5 sm:grid-cols-2">
                  <div>
                    <label class="label" for="discount-start">Start date</label>
                    <input
                      id="discount-start"
                      type="date"
                      class="input"
                      [formField]="discountForm.startsOn"
                      [attr.aria-invalid]="discountForm.startsOn().touched() && discountForm.startsOn().invalid()"
                    />
                    <app-field-error [field]="discountForm.startsOn" />
                  </div>
                  <div>
                    <label class="label" for="discount-end">End date (optional)</label>
                    <input
                      id="discount-end"
                      type="date"
                      class="input"
                      [formField]="discountForm.endsOn"
                      [attr.aria-invalid]="discountForm.endsOn().touched() && discountForm.endsOn().invalid()"
                    />
                    <app-field-error [field]="discountForm.endsOn" />
                  </div>
                  <p class="text-xs text-muted sm:col-span-2">
                    Starts at the beginning of the first day and ends at the end of the last one (UTC).
                  </p>
                </div>
              </section>
            } @else if (discount(); as d) {
              <!-- Read-only -->
              <section class="card" aria-labelledby="details-title">
                <div class="card-header"><h2 id="details-title" class="card-title">Details</h2></div>
                <dl class="divide-y divide-line text-sm">
                  <div class="flex justify-between gap-4 px-5 py-3">
                    <dt class="text-muted">Code</dt>
                    <dd><app-discount-code [code]="d.code" /></dd>
                  </div>
                  <div class="flex justify-between gap-4 px-5 py-3">
                    <dt class="text-muted">Discount</dt>
                    <dd class="font-medium">{{ valueLabel(d) }}</dd>
                  </div>
                  <div class="flex justify-between gap-4 px-5 py-3">
                    <dt class="text-muted">Conditions</dt>
                    <dd class="text-right">{{ conditions(d) }}</dd>
                  </div>
                  <div class="flex justify-between gap-4 px-5 py-3">
                    <dt class="text-muted">Period</dt>
                    <dd>{{ period(d) || 'No dates' }}</dd>
                  </div>
                </dl>
              </section>
            }
          </div>

          <div class="space-y-6 lg:sticky lg:top-20">
            <section class="card" aria-labelledby="summary-title">
              <div class="card-header"><h2 id="summary-title" class="card-title">Summary</h2></div>
              <div class="space-y-2 p-5" aria-live="polite">
                @if (editable()) {
                  @if (model().code) {
                    <p><code class="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[13px] font-medium text-ink">{{ model().code }}</code></p>
                  }
                  <p class="text-sm text-ink" data-testid="discount-summary">{{ summary() }}</p>
                } @else {
                  <p class="text-sm text-ink" data-testid="discount-summary">{{ savedSummary() }}</p>
                }
              </div>
            </section>

            @if (discount(); as d) {
              <section class="card" aria-labelledby="orders-title">
                <div class="card-header">
                  <h2 id="orders-title" class="card-title">Latest orders</h2>
                  <span class="tabular text-xs text-muted">{{ d.orders }} in total</span>
                </div>
                <ul class="divide-y divide-line" aria-label="Orders with this code">
                  @for (o of d.recentOrders; track o.id) {
                    <li class="px-5 py-3 text-sm">
                      <div class="flex items-center justify-between gap-3">
                        <a [routerLink]="['/orders', o.id]" class="font-medium hover:underline">#{{ o.number }}</a>
                        <span class="tabular font-medium">{{ price(o.total) }}</span>
                      </div>
                      <div class="mt-1 flex items-center justify-between gap-3 text-xs text-muted">
                        <span class="truncate">{{ o.customerName }} · {{ o.createdAt | date: 'MMM d, y' }}</span>
                        <app-payment-badge [status]="o.paymentStatus" [partiallyRefunded]="o.refunded > 0 && o.status !== 'refunded'" />
                      </div>
                    </li>
                  } @empty {
                    <li class="px-5 py-8 text-center text-sm text-muted">No orders have used this code yet.</li>
                  }
                </ul>
              </section>
            }
          </div>
        </div>
      </form>
    }

    @if (deleting()) {
      <app-delete-discounts-dialog [codes]="[id()]" (deleted)="deleted()" (closed)="deleting.set(false)" />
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
export class DiscountFormPage implements HasUnsavedChanges {
  private readonly api = inject(DiscountsApi);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly access = inject(AccessService);

  protected readonly price = formatPrice;
  protected readonly message = errorMessage;

  protected readonly types: { value: DiscountType; label: string }[] = (
    Object.entries(DISCOUNT_TYPE_LABELS) as [DiscountType, string][]
  ).map(([value, label]) => ({ value, label }));
  protected readonly scopes: { value: DiscountScopeKind; label: string }[] = [
    { value: 'all', label: 'Whole store' },
    { value: 'categories', label: 'Specific categories' },
    { value: 'products', label: 'Specific products' },
  ];
  protected readonly minimums: { value: MinimumKind; label: string }[] = [
    { value: 'none', label: 'No minimum' },
    { value: 'amount', label: 'Minimum amount' },
    { value: 'quantity', label: 'Minimum quantity' },
  ];

  /** Filters of the list we came from (passed in the navigation state, which survives a reload). */
  protected readonly back: Params =
    (inject(Router).getCurrentNavigation()?.extras.state ?? history.state)?.['discountsQuery'] ?? {};

  protected readonly id = toSignal(this.route.paramMap.pipe(map((p) => p.get('id') ?? '')), {
    initialValue: this.route.snapshot.paramMap.get('id') ?? '',
  });
  protected readonly creating = computed(() => !this.id());
  protected readonly editable = computed(() => this.access.can('discounts.manage'));

  protected readonly categories = rxResource({ stream: () => this.api.categories() });
  protected readonly detail = rxResource({
    params: () => this.id() || undefined,
    stream: ({ params }) => this.api.get(params),
  });
  protected readonly missing = computed(() => notFound(this.detail.error()));

  /** The code as saved (changes after each save or Enable/Disable). */
  protected readonly discount = linkedSignal<DiscountDetail | undefined, DiscountDetail | undefined>({
    source: () => (this.detail.hasValue() ? this.detail.value() : undefined),
    computation: (next) => next,
  });
  protected readonly ready = computed(() => this.creating() || !!this.discount());

  protected readonly model = linkedSignal<DiscountDetail | undefined, DiscountFormModel>({
    source: this.discount,
    computation: (d) => (d ? toFormModel(d) : emptyFormModel()),
  });

  protected readonly discountForm = form(
    this.model,
    (f) => {
      validate(f.code, ({ value }) => {
        const problem = validateCode(value());
        return problem ? { kind: 'code', message: problem } : undefined;
      });
      validate(f.value, ({ value }) => {
        const m = this.model();
        if (m.type === 'free_shipping') return undefined;
        if (m.type === 'percent') {
          const n = parseWhole(value());
          return n >= 1 && n <= 100 ? undefined : { kind: 'value', message: 'Enter a whole number from 1 to 100' };
        }
        const cents = inputToCents(value());
        if (Number.isNaN(cents) || cents <= 0) return { kind: 'value', message: 'Enter an amount greater than zero' };
        return cents > DISCOUNT_LIMITS.fixedMax
          ? { kind: 'value', message: `Use at most €${DISCOUNT_LIMITS.fixedMax / 100}` }
          : undefined;
      });
      validate(f.minValue, ({ value }) => {
        const m = this.model();
        if (m.minKind === 'amount') {
          const cents = inputToCents(value());
          return Number.isNaN(cents) || cents <= 0 ? { kind: 'min', message: 'Enter an amount like 50.00' } : undefined;
        }
        if (m.minKind === 'quantity') {
          const n = parseWhole(value());
          return n >= 1 && n <= DISCOUNT_LIMITS.quantityMax
            ? undefined
            : { kind: 'min', message: `Enter a whole number from 1 to ${DISCOUNT_LIMITS.quantityMax}` };
        }
        return undefined;
      });
      validate(f.usageLimit, ({ value }) => {
        if (!value().trim()) return undefined;
        const n = parseWhole(value());
        if (!(n >= 1)) return { kind: 'limit', message: 'Enter a whole number of at least 1, or leave it empty' };
        const used = this.discount()?.usageCount ?? 0;
        return n < used ? { kind: 'limit', message: `Can't be lower than the ${used} uses so far` } : undefined;
      });
      validate(f.startsOn, ({ value }) => (value() ? undefined : { kind: 'start', message: 'Choose a start date' }));
      validate(f.endsOn, ({ value }) => {
        const start = this.model().startsOn;
        return value() && start && value() <= start
          ? { kind: 'end', message: 'The end date must be after the start date' }
          : undefined;
      });
    },
    {
      submission: {
        action: async (f) => {
          this.error.set(null);
          this.attempted.set(true);
          const current = this.discount();
          const input = toDiscountInput(this.model(), current);
          const problem = validateDiscountInput(input, this.categories.value() ?? []);
          if (problem) {
            this.error.set(problem);
            return undefined;
          }
          try {
            const saved = await firstValueFrom(current ? this.api.update(current.code, input) : this.api.create(input));
            this.saved = true;
            if (current) {
              this.discount.set(saved);
              f().reset(toFormModel(saved));
              this.attempted.set(false);
              this.toast.success('Discount saved.');
            } else {
              this.toast.success(`Discount ${saved.code} created.`);
              await this.router.navigate(['/discounts', saved.code], { replaceUrl: true, state: { discountsQuery: this.back } });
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
  /** After the first save attempt, the errors for what is not a field (categories, products) are shown. */
  protected readonly attempted = signal(false);
  protected readonly toggling = signal(false);
  protected readonly deleting = signal(false);

  // ── Summaries ────────────────────────────────────────────────────────
  /** Preview of what is being filled in. */
  protected readonly summary = computed(() => describeDiscount(toDescription(this.model())));
  /** How the code is saved right now. */
  protected readonly savedSummary = computed(() => {
    const d = this.discount();
    return d
      ? describeDiscount({
          type: d.type,
          value: d.value,
          scope: d.appliesTo.kind,
          categories: d.appliesTo.categories,
          productNames: d.appliesTo.products.map((p) => p.name),
          minSubtotal: d.minSubtotal,
          minQuantity: d.minQuantity,
          usageLimit: d.usageLimit,
          oncePerCustomer: d.oncePerCustomer,
          startsAt: d.startsAt,
          endsAt: d.endsAt,
        })
      : '';
  });

  protected valueLabel = (d: DiscountDetail): string => discountValueLabel(d.type, d.value);
  protected conditions = (d: DiscountDetail): string => discountConditions(d).join(' · ') || 'None';
  protected period = (d: DiscountDetail): string => discountPeriod(d.startsAt, d.endsAt);
  protected usagePercent = (d: DiscountDetail): number =>
    d.usageLimit ? Math.min(100, Math.round((d.usageCount / d.usageLimit) * 100)) : 0;

  /** Missing categories or products for the chosen scope. */
  protected readonly scopeProblem = computed(() => {
    const m = this.model();
    if (m.type === 'free_shipping') return null;
    if (m.scope === 'categories' && !m.categories.length) return 'Choose at least one category.';
    if (m.scope === 'products' && !m.products.length) return 'Choose at least one product.';
    return null;
  });

  // ── Editing of the fields that are not simple inputs ────────────────────
  protected patch(change: Partial<DiscountFormModel>): void {
    this.model.update((m) => ({ ...m, ...change }));
  }

  protected setType(type: DiscountType): void {
    this.patch({ type, value: '' });
  }

  /** The code is always written in uppercase and only with A-Z, 0-9 and hyphen. */
  protected setCode(input: HTMLInputElement): void {
    const code = normalizeCode(input.value).slice(0, DISCOUNT_LIMITS.codeMax);
    input.value = code;
    this.patch({ code });
  }

  protected generate(): void {
    this.patch({ code: generateCode() });
    this.discountForm.code().markAsTouched();
  }

  protected toggleCategory(category: string): void {
    this.model.update((m) => ({
      ...m,
      categories: m.categories.includes(category) ? m.categories.filter((c) => c !== category) : [...m.categories, category],
    }));
  }

  protected readonly productSearch = signal('');
  private readonly productTerm = toSignal(
    toObservable(this.productSearch).pipe(debounceTime(250), distinctUntilChanged()),
    { initialValue: '' },
  );
  protected readonly products = rxResource({
    params: () => this.productTerm().trim() || undefined,
    stream: ({ params }) => (params ? this.api.searchProducts(params) : of([])),
  });
  /** Search results without the products already chosen. */
  protected readonly productResults = computed(() => {
    if (!this.productTerm().trim() || !this.products.hasValue()) return [];
    const chosen = new Set(this.model().products.map((p) => p.id));
    return this.products.value().filter((p) => !chosen.has(p.id));
  });

  protected addProduct(product: DiscountProductOption): void {
    if (this.model().products.length >= DISCOUNT_LIMITS.products) {
      this.toast.show(`You can choose at most ${DISCOUNT_LIMITS.products} products.`, 'info');
      return;
    }
    this.model.update((m) => ({ ...m, products: [...m.products, { id: product.id, name: product.name }] }));
  }

  protected removeProduct(id: string): void {
    this.model.update((m) => ({ ...m, products: m.products.filter((p) => p.id !== id) }));
  }

  // ── Actions on the saved code ─────────────────────────────────────────
  protected async toggleDisabled(): Promise<void> {
    const d = this.discount();
    if (!d) return;
    this.toggling.set(true);
    this.error.set(null);
    try {
      const saved = await firstValueFrom(this.api.setDisabled(d.code, !d.disabled));
      // The button is active only when the form is clean: reloading the model does not lose changes.
      this.discount.set(saved);
      this.toast.success(saved.disabled ? `${saved.code} disabled.` : `${saved.code} enabled.`);
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.toggling.set(false);
    }
  }

  protected deleted(): void {
    this.deleting.set(false);
    this.saved = true;
    this.toast.success(`${this.id()} deleted.`);
    void this.router.navigate(['/discounts'], { queryParams: this.back });
  }

  // ── Unsaved changes ─────────────────────────────────────────────
  private saved = false;
  /** The model as it was at the start (or after the last save), to know whether it changed. */
  private readonly baseline = linkedSignal<unknown, string>({
    source: this.discount,
    computation: () => untracked(() => JSON.stringify(this.model())),
  });
  protected readonly dirty = computed(() => JSON.stringify(this.model()) !== this.baseline());
  protected readonly leaveAsk = signal<((ok: boolean) => void) | null>(null);

  canLeave(): boolean | Promise<boolean> {
    if (this.saved || !this.editable() || !this.dirty()) return true;
    return new Promise<boolean>((resolve) => this.leaveAsk.set(resolve));
  }

  protected answerLeave(ok: boolean): void {
    this.leaveAsk()?.(ok);
    this.leaveAsk.set(null);
  }

  protected warnBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.saved && this.editable() && this.dirty()) event.preventDefault();
  }
}
