import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { errorMessage } from '../../core/api/api-error';
import { AccessService } from '../../core/auth/access.service';
import { ApiError } from '../../core/mock/mock-response';
import { Avatar } from '../../shared/ui/avatar';
import { Icon } from '../../shared/ui/icon';
import { LoadError } from '../../shared/ui/load-error';
import { ToastService } from '../../shared/ui/toast.service';
import { formatPrice } from '../../shared/utils/money';
import { FulfillmentBadge, PaymentBadge } from '../orders/components/order-badges';
import { MarketingBadge } from './components/customer-badges';
import { EditCustomerDialog } from './components/edit-customer-dialog';
import { CustomersApi } from './data-access/customers.api';
import {
  CUSTOMER_LIMITS,
  CustomerDetail,
  CustomerSegmentTag,
  CustomerOrder,
  SUGGESTED_TAGS,
} from './data-access/customers.models';
import { validateNote, validateTag } from './data-access/customers.validation';

const notFound = (e: unknown) => (e instanceof ApiError || e instanceof HttpErrorResponse) && e.status === 404;

const SEGMENT_LABELS: Record<CustomerSegmentTag, string> = {
  new: 'New',
  returning: 'Returning',
  vip: 'VIP',
  at_risk: 'At risk',
  subscribed: 'Subscribed',
};

/** Customer page: data, orders, address, marketing consent, tags and internal notes. */
@Component({
  selector: 'app-customer-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    RouterLink,
    Icon,
    Avatar,
    LoadError,
    MarketingBadge,
    PaymentBadge,
    FulfillmentBadge,
    EditCustomerDialog,
  ],
  template: `
    <a
      routerLink="/customers"
      [queryParams]="back"
      class="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"
    >
      <app-icon name="chevron-left" [size]="16" /> Back to customers
    </a>

    @if (customer(); as c) {
      <header class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div class="flex min-w-0 items-center gap-4">
          <app-avatar [name]="c.name" [size]="56" />
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 class="text-2xl font-semibold tracking-tight">{{ c.name }}</h1>
              @for (s of badges(c); track s) {
                <span class="badge" [class]="s === 'vip' ? 'bg-warn-soft text-warn' : 'bg-surface-2 text-ink-2'">{{ labels[s] }}</span>
              }
            </div>
            <p class="mt-1 text-sm text-muted">
              <a class="hover:underline" [href]="'mailto:' + c.email">{{ c.email }}</a>
              · {{ countryName(c.country) }} · Customer since {{ c.createdAt | date: 'MMM d, y' }}
            </p>
          </div>
        </div>
        @if (canWrite()) {
          <button type="button" class="btn-secondary self-start" (click)="editing.set(true)">
            <app-icon name="user" [size]="16" /> Edit customer
          </button>
        }
      </header>

      @if (!canWrite()) {
        <div class="mb-6 rounded-lg bg-surface-2 px-4 py-3 text-sm text-ink-2">
          <p class="flex items-center gap-2">
            <app-icon name="lock" [size]="14" class="shrink-0 text-muted" />
            Only Owners, Admins and Staff can edit customers.
          </p>
        </div>
      }

      <dl class="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4" aria-label="Customer summary">
        <div class="card p-5">
          <dt class="text-sm font-medium text-ink-2">Orders</dt>
          <dd class="tabular mt-2 text-2xl font-semibold tracking-tight">{{ c.stats.orders }}</dd>
        </div>
        <div class="card p-5">
          <dt class="text-sm font-medium text-ink-2">Total spent</dt>
          <dd class="tabular mt-2 text-2xl font-semibold tracking-tight">{{ price(c.stats.totalSpent) }}</dd>
        </div>
        <div class="card p-5">
          <dt class="text-sm font-medium text-ink-2">Average order</dt>
          <dd class="tabular mt-2 text-2xl font-semibold tracking-tight">
            {{ c.stats.averageOrder ? price(c.stats.averageOrder) : '–' }}
          </dd>
        </div>
        <div class="card p-5">
          <dt class="text-sm font-medium text-ink-2">Last order</dt>
          <dd class="mt-2 text-2xl font-semibold tracking-tight">
            {{ c.stats.lastOrderAt ? (c.stats.lastOrderAt | date: 'MMM d, y') : '–' }}
          </dd>
        </div>
      </dl>

      <!-- Mobile: notes and tags right after the KPIs, orders at the bottom. Desktop: orders on the left, tags and notes on the right. -->
      <div class="grid items-start gap-6 lg:grid-cols-3">
        <div class="flex flex-col gap-6 lg:col-start-3 lg:row-start-1">
          <section class="card order-2 lg:order-1" aria-labelledby="tags-title">
            <div class="card-header"><h2 id="tags-title" class="card-title">Tags</h2></div>
            <div class="space-y-3 p-5 text-sm">
              @if (c.tags.length) {
                <ul class="flex flex-wrap gap-2" aria-label="Tags">
                  @for (t of c.tags; track t) {
                    <li class="badge gap-1 bg-accent-soft text-accent">
                      {{ t }}
                      @if (canWrite()) {
                        <button
                          type="button"
                          class="-mr-1 grid size-5 cursor-pointer place-items-center rounded-full hover:bg-accent/15"
                          [attr.aria-label]="'Remove tag ' + t"
                          [disabled]="busy()"
                          (click)="removeTag(t)"
                        >
                          <app-icon name="x" [size]="12" />
                        </button>
                      }
                    </li>
                  }
                </ul>
              } @else {
                <p class="text-muted">No tags yet.</p>
              }
              @if (canWrite()) {
                <form class="space-y-2" (submit)="addTag($event)">
                  <label class="label" for="new-tag">Add a tag</label>
                  <div class="flex gap-2">
                    <input
                      id="new-tag"
                      class="input"
                      list="tag-suggestions"
                      autocomplete="off"
                      placeholder="e.g. wholesale"
                      [maxLength]="tagMax"
                      [value]="tagText()"
                      (input)="tagText.set($any($event.target).value)"
                    />
                    <datalist id="tag-suggestions">
                      @for (t of suggestions(c); track t) {
                        <option [value]="t"></option>
                      }
                    </datalist>
                    <button type="submit" class="btn-secondary" [disabled]="busy()">Add</button>
                  </div>
                  @if (tagError(); as err) {
                    <p class="field-error" role="alert">{{ err }}</p>
                  }
                </form>
              }
            </div>
          </section>

          <section class="card order-1 lg:order-2" aria-labelledby="notes-title">
            <div class="card-header"><h2 id="notes-title" class="card-title">Internal notes</h2></div>
            <div class="space-y-4 p-5">
              @if (canWrite()) {
                <form class="space-y-2" (submit)="addNote($event)">
                  <label class="label" for="new-note">Add a note</label>
                  <textarea
                    id="new-note"
                    class="input min-h-20 py-2"
                    rows="3"
                    placeholder="Only your team can see notes."
                    [maxLength]="noteMax"
                    [value]="noteText()"
                    (input)="noteText.set($any($event.target).value)"
                  ></textarea>
                  @if (noteError(); as err) {
                    <p class="field-error" role="alert">{{ err }}</p>
                  }
                  <button type="submit" class="btn-secondary" [disabled]="busy()">Add note</button>
                </form>
              }
              @if (c.notes.length) {
                <ul class="divide-y divide-line" aria-label="Notes">
                  @for (n of c.notes; track n.id) {
                    <li class="flex items-start gap-3 py-3 first:pt-0">
                      <div class="min-w-0 flex-1">
                        <p class="text-sm break-words whitespace-pre-wrap text-ink">{{ n.text }}</p>
                        <p class="mt-1 text-xs text-muted">
                          {{ n.author ?? 'Team' }} · {{ n.createdAt | date: 'MMM d, y, HH:mm' }}
                        </p>
                      </div>
                      @if (canWrite()) {
                        <button
                          type="button"
                          class="btn-icon size-9"
                          aria-label="Delete note"
                          [disabled]="busy()"
                          (click)="deleteNote(n.id)"
                        >
                          <app-icon name="trash" [size]="16" />
                        </button>
                      }
                    </li>
                  }
                </ul>
              } @else {
                <p class="text-sm text-muted">No notes yet.</p>
              }
            </div>
          </section>

          <section class="card order-3" aria-labelledby="marketing-title">
            <div class="card-header"><h2 id="marketing-title" class="card-title">Marketing</h2></div>
            <div class="space-y-3 p-5 text-sm">
              <label class="flex items-center justify-between gap-4">
                <span>
                  <span class="block font-medium text-ink">Marketing emails</span>
                  <span class="block text-xs text-muted">Agreed to receive offers and news.</span>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  class="switch shrink-0"
                  aria-label="Marketing emails"
                  [checked]="c.marketingOptIn"
                  [disabled]="!canWrite() || busy()"
                  (change)="setMarketing($any($event.target))"
                />
              </label>
              <app-marketing-badge [subscribed]="c.marketingOptIn" />
            </div>
          </section>

          <section class="card order-4" aria-labelledby="address-title">
            <div class="card-header"><h2 id="address-title" class="card-title">Default address</h2></div>
            @if (c.address; as a) {
              <address class="p-5 text-sm leading-relaxed not-italic">
                <p class="font-medium">{{ a.name }}</p>
                <p>{{ a.line1 }}</p>
                @if (a.line2) {
                  <p>{{ a.line2 }}</p>
                }
                <p>
                  {{ a.postalCode }} {{ a.city }}
                  @if (a.region) {
                    ({{ a.region }})
                  }
                </p>
                <p>{{ a.countryName }}</p>
                <p class="mt-2 text-xs text-muted">Taken from the latest order.</p>
              </address>
            } @else {
              <p class="p-5 text-sm text-muted">No address yet: it comes from the first order.</p>
            }
          </section>
        </div>

          <section class="card lg:col-span-2 lg:col-start-1 lg:row-start-1" aria-labelledby="orders-title">
            <div class="card-header"><h2 id="orders-title" class="card-title">Orders</h2></div>
            @if (c.orders.length) {
              <ul class="divide-y divide-line" aria-label="Customer orders">
                @for (o of recentOrders(c); track o.id) {
                  <li class="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 text-sm">
                    <a
                      [routerLink]="['/orders', o.id]"
                      class="font-medium hover:underline"
                      [attr.aria-label]="'Order #' + o.number"
                      >#{{ o.number }}</a
                    >
                    <span class="text-muted">{{ o.createdAt | date: 'MMM d, y' }}</span>
                    <span class="flex flex-wrap items-center gap-1.5">
                      <app-payment-badge [status]="o.paymentStatus" [partiallyRefunded]="partiallyRefunded(o)" />
                      <app-fulfillment-badge [status]="o.status" [showEmpty]="false" />
                    </span>
                    <span class="tabular ml-auto text-right">
                      <span class="font-medium">{{ price(o.total) }}</span>
                      @if (o.refunded > 0) {
                        <span class="block text-xs text-muted">{{ price(o.refunded) }} refunded</span>
                      }
                    </span>
                  </li>
                }
              </ul>
              @if (c.orders.length > recentLimit) {
                <div class="border-t border-line px-5 py-3 text-sm">
                  <a
                    routerLink="/orders"
                    [queryParams]="{ customer: c.id }"
                    class="font-medium text-accent hover:underline"
                    >View all {{ c.orders.length }} orders</a
                  >
                </div>
              }
            } @else {
              <p class="px-5 py-10 text-center text-sm text-muted">This customer hasn't ordered yet.</p>
            }
          </section>
      </div>

      @if (editing()) {
        <app-edit-customer-dialog
          [customer]="c"
          (done)="saved($event)"
          (closed)="editing.set(false)"
        />
      }
    } @else if (missing()) {
      <div class="card px-4 py-16 text-center">
        <app-icon name="search" [size]="28" class="text-muted" />
        <h1 class="mt-3 text-lg font-semibold">Customer not found</h1>
        <p class="mt-1 text-sm text-muted">This customer doesn't exist or was removed.</p>
        <a routerLink="/customers" [queryParams]="back" class="btn-secondary mt-4">Go to customers</a>
      </div>
    } @else if (detail.error(); as err) {
      <app-load-error [message]="message(err)" (retry)="detail.reload()" />
    } @else {
      <div class="space-y-6" aria-busy="true" aria-label="Loading customer">
        <div class="h-14 w-72 animate-pulse rounded-md bg-surface-2"></div>
        <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
          @for (i of [1, 2, 3, 4]; track i) {
            <div class="h-24 animate-pulse rounded-xl bg-surface-2"></div>
          }
        </div>
        <div class="grid gap-6 lg:grid-cols-3">
          <div class="h-72 animate-pulse rounded-xl bg-surface-2 lg:col-span-2"></div>
          <div class="h-72 animate-pulse rounded-xl bg-surface-2"></div>
        </div>
      </div>
    }
  `,
})
export class CustomerDetailPage {
  private readonly api = inject(CustomersApi);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly access = inject(AccessService);

  protected readonly price = formatPrice;
  protected readonly message = errorMessage;
  protected readonly labels = SEGMENT_LABELS;
  protected readonly noteMax = CUSTOMER_LIMITS.noteMax;
  protected readonly tagMax = CUSTOMER_LIMITS.tagMax;
  private readonly regions = new Intl.DisplayNames(['en'], { type: 'region' });
  protected readonly countryName = (code: string) => this.regions.of(code) ?? code;
  protected readonly canWrite = computed(() => this.access.can('customers.write'));

  /** Filters of the list we came from (passed in the navigation state, which survives a reload). */
  protected readonly back: Params =
    (inject(Router).getCurrentNavigation()?.extras.state ?? history.state)?.['customersQuery'] ?? {};

  private readonly id = toSignal(this.route.paramMap.pipe(map((p) => p.get('id') ?? '')), { initialValue: '' });
  protected readonly detail = rxResource({
    params: () => this.id(),
    stream: ({ params }) => this.api.get(params),
  });

  /** The customer shown: the loaded one, then the one returned by each action. */
  protected readonly customer = linkedSignal<CustomerDetail | undefined, CustomerDetail | undefined>({
    source: () => (this.detail.hasValue() ? this.detail.value() : undefined),
    computation: (next) => next,
  });
  protected readonly missing = computed(() => notFound(this.detail.error()));

  protected readonly editing = signal(false);
  protected readonly busy = signal(false);
  protected readonly noteText = signal('');
  protected readonly noteError = signal<string | null>(null);
  protected readonly tagText = signal('');
  protected readonly tagError = signal<string | null>(null);

  /** Labels in the header: the segments that say something (consent already has its own box). */
  protected badges(c: CustomerDetail): CustomerSegmentTag[] {
    return c.segments.filter((s) => s !== 'subscribed');
  }

  /** The orders shown on the page; the rest is in the orders list filtered by customer. */
  protected readonly recentLimit = 10;

  protected recentOrders(c: CustomerDetail): CustomerOrder[] {
    return c.orders.slice(0, this.recentLimit);
  }

  protected partiallyRefunded(o: CustomerOrder): boolean {
    return o.refunded > 0 && o.refunded < o.total && o.paymentStatus === 'paid';
  }

  protected suggestions(c: CustomerDetail): string[] {
    return SUGGESTED_TAGS.filter((t) => !c.tags.includes(t));
  }

  protected saved(c: CustomerDetail): void {
    this.editing.set(false);
    this.customer.set(c);
    this.toast.success('Customer updated.');
  }

  protected async setMarketing(toggle: HTMLInputElement): Promise<void> {
    const optIn = toggle.checked;
    const done = await this.run(() => this.api.setMarketing(this.customer()!.id, optIn));
    if (done) this.toast.success(optIn ? 'Subscribed to marketing emails.' : 'Unsubscribed from marketing emails.');
    else toggle.checked = !optIn; // if the server refuses, the switch goes back to how it was
  }

  protected async addNote(event: Event): Promise<void> {
    event.preventDefault();
    const text = this.noteText();
    const invalid = validateNote(text);
    this.noteError.set(invalid);
    if (invalid) return;
    if (await this.run(() => this.api.addNote(this.customer()!.id, text))) {
      this.noteText.set('');
      this.toast.success('Note added.');
    }
  }

  protected async deleteNote(noteId: string): Promise<void> {
    if (await this.run(() => this.api.deleteNote(this.customer()!.id, noteId))) this.toast.success('Note deleted.');
  }

  protected async addTag(event: Event): Promise<void> {
    event.preventDefault();
    const tag = this.tagText();
    const invalid = validateTag(tag);
    this.tagError.set(invalid);
    if (invalid) return;
    if (await this.run(() => this.api.addTag(this.customer()!.id, tag))) {
      this.tagText.set('');
      this.toast.success(`Tag "${tag.trim().toLowerCase()}" added.`);
    }
  }

  protected async removeTag(tag: string): Promise<void> {
    if (await this.run(() => this.api.removeTag(this.customer()!.id, tag))) this.toast.success(`Tag "${tag}" removed.`);
  }

  /** Runs an action and shows the updated page; server errors end up in an alert. */
  private async run(action: () => ReturnType<CustomersApi['get']>): Promise<boolean> {
    this.busy.set(true);
    try {
      this.customer.set(await firstValueFrom(action()));
      return true;
    } catch (e) {
      this.toast.error(errorMessage(e));
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
