import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ApiError } from '../../core/mock/mock-response';
import { errorMessage } from '../../core/api/api-error';
import { AccessService } from '../../core/auth/access.service';
import { Avatar } from '../../shared/ui/avatar';
import { Icon, IconName } from '../../shared/ui/icon';
import { LoadError } from '../../shared/ui/load-error';
import { ToastService } from '../../shared/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { formatPrice } from '../../shared/utils/money';
import { CancelOrderDialog } from './components/cancel-order-dialog';
import { FulfillOrderDialog } from './components/fulfill-order-dialog';
import { FulfillmentBadge, PaymentBadge } from './components/order-badges';
import { RefundOrderDialog } from './components/refund-order-dialog';
import { OrdersApi } from './data-access/orders.api';
import { CHANNEL_LABELS, OrderDetail, OrderEventType } from './data-access/orders.models';

const EVENT_ICONS: Record<OrderEventType, IconName> = {
  created: 'plus',
  paid: 'credit-card',
  fulfilled: 'package',
  refunded: 'dollar-sign',
  cancelled: 'circle-x',
  note: 'file-text',
};

const notFound = (e: unknown) =>
  (e instanceof ApiError || e instanceof HttpErrorResponse) && e.status === 404;

/** Detail of an order: lines, totals, customer, address, history and actions (depending on status and permissions). */
@Component({
  selector: 'app-order-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    RouterLink,
    Icon,
    Avatar,
    LoadError,
    PaymentBadge,
    FulfillmentBadge,
    FulfillOrderDialog,
    RefundOrderDialog,
    CancelOrderDialog,
  ],
  template: `
    <a
      routerLink="/orders"
      [queryParams]="back"
      class="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"
    >
      <app-icon name="chevron-left" [size]="16" /> Back to orders
    </a>

    @if (order(); as o) {
      <header class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div class="flex flex-wrap items-center gap-3">
            <h1 class="text-2xl font-semibold tracking-tight">Order #{{ o.number }}</h1>
            <app-payment-badge
              [status]="o.paymentStatus"
              [partiallyRefunded]="partiallyRefunded()"
            />
            <app-fulfillment-badge [status]="o.status" />
          </div>
          <p class="mt-1 text-sm text-muted">
            Placed {{ o.createdAt | date: 'MMM d, y, HH:mm' }} · {{ channelLabels[o.channel] }}
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          @if (canFulfill()) {
            <button type="button" class="btn-primary" (click)="fulfilling.set(true)">
              <app-icon name="package" [size]="16" /> Fulfill
            </button>
          }
          @if (canRefund()) {
            <button type="button" class="btn-secondary" (click)="refunding.set(true)">
              <app-icon name="dollar-sign" [size]="16" /> Refund
            </button>
          }
          @if (canCancel()) {
            <button type="button" class="btn-secondary text-bad" (click)="cancelling.set(true)">
              <app-icon name="circle-x" [size]="16" /> Cancel order
            </button>
          }
        </div>
      </header>

      @if (permissionNotes().length) {
        <div class="mb-6 space-y-1 rounded-lg bg-surface-2 px-4 py-3 text-sm text-ink-2">
          @for (note of permissionNotes(); track note) {
            <p class="flex items-center gap-2">
              <app-icon name="lock" [size]="14" class="shrink-0 text-muted" /> {{ note }}
            </p>
          }
        </div>
      }

      <div class="grid items-start gap-6 lg:grid-cols-3">
        <div class="space-y-6 lg:col-span-2">
          <section class="card" aria-labelledby="items-title">
            <div class="card-header"><h2 id="items-title" class="card-title">Items</h2></div>
            <ul class="divide-y divide-line">
              @for (line of o.lines; track line.sku) {
                <li class="flex items-start justify-between gap-4 px-5 py-3.5">
                  <div class="min-w-0">
                    <p class="font-medium">{{ line.productName }}</p>
                    <p class="text-sm text-muted">{{ line.variantTitle }} · {{ line.sku }}</p>
                  </div>
                  <div class="shrink-0 text-right">
                    <p class="tabular font-medium">{{ price(line.lineTotal) }}</p>
                    <p class="tabular text-xs text-muted">
                      {{ line.quantity }} × {{ price(line.unitPrice) }}
                    </p>
                  </div>
                </li>
              }
            </ul>
            <dl class="tabular space-y-2 border-t border-line px-5 py-4 text-sm">
              <div class="flex justify-between">
                <dt class="text-muted">Subtotal</dt>
                <dd>{{ price(o.subtotal) }}</dd>
              </div>
              @if (o.discount > 0) {
                <div class="flex justify-between">
                  <dt class="text-muted">
                    Discount
                    @if (o.discountCode) {
                      <span class="badge bg-surface-2 text-ink-2">{{ o.discountCode }}</span>
                    }
                  </dt>
                  <dd>−{{ price(o.discount) }}</dd>
                </div>
              }
              <div class="flex justify-between">
                <dt class="text-muted">Shipping</dt>
                <dd>{{ o.shipping ? price(o.shipping) : 'Free' }}</dd>
              </div>
              <div class="flex justify-between">
                <dt class="text-muted">Tax</dt>
                <dd>{{ price(o.tax) }}</dd>
              </div>
              <div class="flex justify-between border-t border-line pt-2 font-semibold">
                <dt>Total</dt>
                <dd>{{ price(o.total) }}</dd>
              </div>
              @if (o.refunded > 0) {
                <div class="flex justify-between">
                  <dt class="text-muted">Refunded</dt>
                  <dd>−{{ price(o.refunded) }}</dd>
                </div>
                <div class="flex justify-between font-semibold">
                  <dt>Net</dt>
                  <dd>{{ price(o.net) }}</dd>
                </div>
              }
            </dl>
          </section>

          <section class="card" aria-labelledby="timeline-title">
            <div class="card-header"><h2 id="timeline-title" class="card-title">Timeline</h2></div>
            <ol class="space-y-5 p-5" aria-label="Order history">
              @for (event of timeline(); track event.id) {
                <li class="flex gap-3">
                  <span
                    class="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-surface-2 text-ink-2"
                  >
                    <app-icon [name]="eventIcon[event.type]" [size]="14" />
                  </span>
                  <div class="min-w-0 text-sm">
                    <p class="font-medium">{{ event.message }}</p>
                    @if (event.trackingNumber) {
                      <p class="text-ink-2">
                        {{ event.carrier }} · tracking
                        <span class="tabular">{{ event.trackingNumber }}</span>
                        @if (event.notifiedCustomer) {
                          · customer notified
                        }
                      </p>
                    }
                    @if (event.reason) {
                      <p class="text-ink-2">Reason: {{ event.reason }}</p>
                    }
                    <p class="text-xs text-muted">{{ event.at | date: 'MMM d, y, HH:mm' }}</p>
                  </div>
                </li>
              }
            </ol>
          </section>
        </div>

        <div class="space-y-6">
          <section class="card" aria-labelledby="customer-title">
            <div class="card-header"><h2 id="customer-title" class="card-title">Customer</h2></div>
            <div class="space-y-4 p-5 text-sm">
              <div class="flex items-center gap-3">
                <app-avatar [name]="o.customer.name" />
                <div class="min-w-0">
                  <a
                    [routerLink]="['/customers', o.customer.id]"
                    class="block truncate py-0.5 font-medium hover:underline"
                    >{{ o.customer.name }}</a
                  >
                  <a
                    class="block truncate py-0.5 text-muted hover:underline"
                    [href]="'mailto:' + o.customer.email"
                    >{{ o.customer.email }}</a
                  >
                </div>
              </div>
              <dl class="space-y-2">
                <div class="flex justify-between">
                  <dt class="text-muted">Country</dt>
                  <dd>{{ countryName(o.customer.country) }}</dd>
                </div>
                <div class="flex justify-between">
                  <dt class="text-muted">Orders</dt>
                  <dd class="tabular">{{ o.customer.ordersCount }}</dd>
                </div>
                <div class="flex justify-between">
                  <dt class="text-muted">Total spent</dt>
                  <dd class="tabular">{{ price(o.customer.totalSpent) }}</dd>
                </div>
              </dl>
            </div>
          </section>

          <section class="card" aria-labelledby="address-title">
            <div class="card-header">
              <h2 id="address-title" class="card-title">Shipping address</h2>
            </div>
            <address class="p-5 text-sm leading-relaxed not-italic">
              <p class="font-medium">{{ o.shippingAddress.name }}</p>
              <p>{{ o.shippingAddress.line1 }}</p>
              @if (o.shippingAddress.line2) {
                <p>{{ o.shippingAddress.line2 }}</p>
              }
              <p>
                {{ o.shippingAddress.postalCode }} {{ o.shippingAddress.city }}
                @if (o.shippingAddress.region) {
                  ({{ o.shippingAddress.region }})
                }
              </p>
              <p>{{ o.shippingAddress.countryName }}</p>
            </address>
          </section>
        </div>
      </div>

      @if (fulfilling()) {
        <app-fulfill-order-dialog
          [order]="o"
          (done)="updated($event, 'Order #' + o.number + ' marked as fulfilled.')"
          (closed)="fulfilling.set(false)"
        />
      }
      @if (refunding()) {
        <app-refund-order-dialog
          [order]="o"
          (done)="updated($event, 'Refund recorded for order #' + o.number + '.')"
          (closed)="refunding.set(false)"
        />
      }
      @if (cancelling()) {
        <app-cancel-order-dialog
          [order]="o"
          (done)="updated($event, 'Order #' + o.number + ' cancelled.')"
          (closed)="cancelling.set(false)"
        />
      }
    } @else if (missing()) {
      <div class="card px-4 py-16 text-center">
        <app-icon name="search" [size]="28" class="text-muted" />
        <h1 class="mt-3 text-lg font-semibold">Order not found</h1>
        <p class="mt-1 text-sm text-muted">This order doesn't exist or was removed.</p>
        <a routerLink="/orders" [queryParams]="back" class="btn-secondary mt-4">Go to orders</a>
      </div>
    } @else if (detail.error(); as err) {
      <app-load-error [message]="message(err)" (retry)="detail.reload()" />
    } @else {
      <div class="space-y-6" aria-busy="true" aria-label="Loading order">
        <div class="h-9 w-64 animate-pulse rounded-md bg-surface-2"></div>
        <div class="grid gap-6 lg:grid-cols-3">
          <div class="h-72 animate-pulse rounded-xl bg-surface-2 lg:col-span-2"></div>
          <div class="h-72 animate-pulse rounded-xl bg-surface-2"></div>
        </div>
      </div>
    }
  `,
})
export class OrderDetailPage {
  private readonly api = inject(OrdersApi);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  protected readonly access = inject(AccessService);

  protected readonly price = formatPrice;
  protected readonly message = errorMessage;
  protected readonly channelLabels = CHANNEL_LABELS;
  protected readonly eventIcon = EVENT_ICONS;
  private readonly regions = new Intl.DisplayNames(['en'], { type: 'region' });
  protected readonly countryName = (code: string) => this.regions.of(code) ?? code;

  /** Filters of the list we came from (passed in the navigation state, which survives a reload). */
  protected readonly back: Params =
    (inject(Router).getCurrentNavigation()?.extras.state ?? history.state)?.['ordersQuery'] ?? {};

  private readonly id = toSignal(this.route.paramMap.pipe(map((p) => p.get('id') ?? '')), {
    initialValue: '',
  });
  protected readonly detail = rxResource({
    params: () => this.id(),
    stream: ({ params }) => this.api.get(params),
  });

  /** The order shown: the loaded one, then the one returned by each action. */
  protected readonly order = linkedSignal<OrderDetail | undefined, OrderDetail | undefined>({
    source: () => (this.detail.hasValue() ? this.detail.value() : undefined),
    computation: (next) => next,
  });
  protected readonly missing = computed(() => notFound(this.detail.error()));

  protected readonly fulfilling = signal(false);
  protected readonly refunding = signal(false);
  protected readonly cancelling = signal(false);

  private readonly canManage = computed(() => this.access.can('orders.manage'));
  private readonly canRefundRole = computed(() => this.access.can('orders.refund'));
  private readonly fulfillable = computed(() => this.order()?.status === 'paid');
  private readonly cancellable = computed(
    () => this.order()?.status === 'paid' || this.order()?.status === 'pending',
  );
  private readonly refundable = computed(() => (this.order()?.refundable ?? 0) > 0);

  protected readonly canFulfill = computed(() => this.canManage() && this.fulfillable());
  protected readonly canCancel = computed(() => this.canManage() && this.cancellable());
  protected readonly canRefund = computed(() => this.canRefundRole() && this.refundable());

  protected readonly partiallyRefunded = computed(() => {
    const o = this.order();
    return !!o && o.refunded > 0 && o.refunded < o.total && o.paymentStatus === 'paid';
  });

  /** Newest to oldest. */
  protected readonly timeline = computed(() => [...(this.order()?.events ?? [])].reverse());

  /** Those without permission do not see the buttons: a line explains who can do it. */
  protected readonly permissionNotes = computed(() => {
    const notes: string[] = [];
    if (!this.canManage() && (this.fulfillable() || this.cancellable())) {
      notes.push('Only Owners, Admins and Staff can fulfill or cancel orders.');
    }
    if (!this.canRefundRole() && this.refundable())
      notes.push('Only Owners and Admins can refund orders.');
    return notes;
  });

  protected updated(order: OrderDetail, successMessage: string): void {
    this.fulfilling.set(false);
    this.refunding.set(false);
    this.cancelling.set(false);
    this.order.set(order);
    this.toast.success(successMessage);
  }
}
