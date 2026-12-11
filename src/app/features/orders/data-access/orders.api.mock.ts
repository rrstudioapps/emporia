import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AccessService } from '../../../core/auth/access.service';
import { AuthService } from '../../../core/auth/auth.service';
import { mockForbidden } from '../../../core/mock/mock-access';
import { mockError, mockResponse } from '../../../core/mock/mock-response';
import { refundedOf } from '../../../core/mock/store-data';
import { OrderChangeRequest, StoreState } from '../../../core/mock/store-state';
import { Order, OrderEvent, OrderStatus, PaymentStatus } from '../../../core/store/store.models';
import { formatPrice } from '../../../shared/utils/money';
import { OrdersApi } from './orders.api';
import { baseEvents, carriersFor, shippingAddressFor, trackingNumberFor } from './orders.mock-data';
import {
  CancelRequest,
  FulfillManyResult,
  FulfillRequest,
  ORDER_PERIODS,
  ORDER_TABS,
  OrderDetail,
  OrderLine,
  OrderPage,
  OrderQuery,
  OrderSummary,
  OrderTab,
  RefundRequest,
} from './orders.models';

/** Status of an order that matters for the action rules (comes from the shared store state). */
interface OrderState {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  refunded: number;
}

const TAB_STATUS: Record<OrderTab, OrderStatus | null> = {
  all: null,
  unfulfilled: 'paid',
  unpaid: 'pending',
  fulfilled: 'fulfilled',
  refunded: 'refunded',
  cancelled: 'cancelled',
};

const DAY = 86_400_000;

/**
 * Fake orders backend on the shared store state (core/mock/store-state.ts: generated data
 * plus user edits). It applies the rules of a real server: permissions (403), incompatible
 * status (409), invalid data (422). Refunds and cancellations with "restock" put the stock back.
 */
@Injectable()
export class MockOrdersApi extends OrdersApi {
  private readonly access = inject(AccessService);
  private readonly auth = inject(AuthService);
  private readonly store = inject(StoreState);

  list(query: OrderQuery): Observable<OrderPage> {
    return mockResponse(() => {
      // The counts ignore the chosen tab, so each tab shows its own total.
      const base = this.filter({ ...query, tab: 'all' });
      const counts = Object.fromEntries(ORDER_TABS.map((t) => [t.value, 0])) as Record<
        OrderTab,
        number
      >;
      counts.all = base.length;
      for (const o of base) {
        for (const tab of ORDER_TABS)
          if (tab.value !== 'all' && matchesTab(o.status, tab.value)) counts[tab.value]++;
      }
      const filtered = this.sort(
        base.filter((o) => matchesTab(o.status, query.tab)),
        query,
      );
      const start = (query.page - 1) * query.pageSize;
      return {
        items: filtered.slice(start, start + query.pageSize),
        total: filtered.length,
        page: query.page,
        pageSize: query.pageSize,
        counts,
      };
    });
  }

  export(query: Omit<OrderQuery, 'page' | 'pageSize'>): Observable<OrderSummary[]> {
    return mockResponse(() => this.sort(this.filter(query), query));
  }

  get(id: string): Observable<OrderDetail> {
    const order = this.store.order(id);
    if (!order) return mockError('This order no longer exists.', 404);
    return mockResponse(() => this.detail(order));
  }

  fulfill(id: string, request: FulfillRequest): Observable<OrderDetail> {
    const denied = mockForbidden(this.access, 'orders.manage');
    if (denied) return denied;
    const order = this.store.order(id);
    if (!order) return mockError('This order no longer exists.', 404);
    const conflict = fulfillConflict(this.state(order));
    if (conflict) return mockError(conflict, 409);
    const carrier = request.carrier.trim();
    const trackingNumber = request.trackingNumber.trim();
    if (!carrier) return mockError('Choose a carrier.', 422);
    if (!trackingNumber) return mockError('Enter the tracking number.', 422);
    return mockResponse(() => {
      this.applyFulfillment(order, carrier, trackingNumber, request.notifyCustomer);
      return this.detail(order);
    });
  }

  refund(id: string, request: RefundRequest): Observable<OrderDetail> {
    const denied = mockForbidden(this.access, 'orders.refund');
    if (denied) return denied;
    const order = this.store.order(id);
    if (!order) return mockError('This order no longer exists.', 404);
    const state = this.state(order);
    const conflict = refundConflict(state);
    if (conflict) return mockError(conflict, 409);
    const refundable = order.total - state.refunded;
    if (!Number.isInteger(request.amount) || request.amount <= 0) {
      return mockError('Enter a refund amount greater than zero.', 422);
    }
    if (request.amount > refundable) {
      return mockError(
        `The refund can't exceed ${formatPrice(refundable)}, the amount still refundable.`,
        422,
      );
    }
    return mockResponse(() => {
      const refunded = state.refunded + request.amount;
      const full = refunded === order.total;
      const reason = request.reason.trim();
      this.record(
        order,
        {
          status: full ? 'refunded' : state.status,
          paymentStatus: full ? 'refunded' : state.paymentStatus,
          refunded,
        },
        {
          type: 'refunded',
          message: `${full ? 'Refunded' : 'Partially refunded'} ${formatPrice(request.amount)}${request.restock ? ', items restocked' : ''}`,
          amount: request.amount,
          ...(reason ? { reason } : {}),
          restocked: request.restock,
        },
        request.restock ? 'refunded' : false,
      );
      return this.detail(order);
    });
  }

  cancel(id: string, request: CancelRequest): Observable<OrderDetail> {
    const denied = mockForbidden(this.access, 'orders.manage');
    if (denied) return denied;
    const order = this.store.order(id);
    if (!order) return mockError('This order no longer exists.', 404);
    const state = this.state(order);
    const conflict = cancelConflict(state);
    if (conflict) return mockError(conflict, 409);
    return mockResponse(() => {
      // A paid order goes back to the customer in full: whatever is still to be refunded is refunded now.
      const wasPaid = state.status === 'paid';
      const reimbursed = wasPaid ? order.total - state.refunded : 0;
      const reason = request.reason.trim();
      this.record(
        order,
        {
          status: 'cancelled',
          paymentStatus: wasPaid ? 'refunded' : 'voided',
          refunded: wasPaid ? order.total : 0,
        },
        {
          type: 'cancelled',
          message:
            reimbursed > 0
              ? `Order cancelled, ${formatPrice(reimbursed)} refunded`
              : 'Order cancelled',
          ...(reason ? { reason } : {}),
          restocked: request.restock,
        },
        request.restock ? 'all' : false,
      );
      return this.detail(order);
    });
  }

  fulfillMany(ids: string[]): Observable<FulfillManyResult> {
    const denied = mockForbidden(this.access, 'orders.manage');
    if (denied) return denied;
    return mockResponse(() => {
      const result: FulfillManyResult = { fulfilled: [], skipped: [] };
      for (const id of new Set(ids)) {
        const order = this.store.order(id);
        const reason = order ? fulfillConflict(this.state(order)) : 'This order no longer exists.';
        if (!order || reason) {
          result.skipped.push({ id, reason: reason ?? '' });
          continue;
        }
        // In bulk, carrier and tracking are assigned automatically, as the carrier integration would do.
        const carrier = carriersFor(order.shippingCountry)[0];
        this.applyFulfillment(
          order,
          carrier,
          trackingNumberFor(carrier, order.number + Date.now()),
          true,
        );
        result.fulfilled.push(id);
      }
      return result;
    });
  }

  // ── State ─────────────────────────────────────────────────────────────

  private state(order: Order): OrderState {
    return { status: order.status, paymentStatus: order.paymentStatus, refunded: refundedOf(order) };
  }

  /** Saves the new status and the event (the "server" assigns id and date); the shared state also updates the stock. */
  private record(
    order: Order,
    next: OrderState,
    event: Omit<OrderEvent, 'id' | 'at'>,
    restock: OrderChangeRequest['restock'] = false,
  ): void {
    this.store.applyOrderChange(order.id, { ...next, event, restock, user: this.auth.user()?.name ?? null });
  }

  private applyFulfillment(
    order: Order,
    carrier: string,
    trackingNumber: string,
    notify: boolean,
  ): void {
    this.record(
      order,
      { ...this.state(order), status: 'fulfilled' },
      {
        type: 'fulfilled',
        message: `Shipped with ${carrier}`,
        carrier,
        trackingNumber,
        notifiedCustomer: notify,
      },
    );
  }

  // ── Reads ───────────────────────────────────────────────────────────

  private summary(order: Order): OrderSummary {
    const state = this.state(order);
    const customer = this.store.customer(order.customerId)!;
    return {
      id: order.id,
      number: order.number,
      createdAt: order.createdAt,
      customerName: customer.name,
      customerEmail: customer.email,
      channel: order.channel,
      status: state.status,
      paymentStatus: state.paymentStatus,
      itemCount: order.items.reduce((sum, it) => sum + it.quantity, 0),
      total: order.total,
      refunded: state.refunded,
    };
  }

  private detail(stale: Order): OrderDetail {
    // After an action the order has changed in the shared state: it is read again, never the one passed by the caller.
    const order = this.store.order(stale.id)!;
    const summary = this.summary(order);
    const customer = this.store.customer(order.customerId)!;
    const lines: OrderLine[] = order.items.map((it) => {
      const product = this.store.productForOrders(it.productId);
      const variant = product?.variants.find((v) => v.sku === it.variantSku);
      return {
        productId: it.productId,
        productName: product?.name ?? 'Deleted product',
        variantTitle: variant?.title ?? 'Default',
        sku: it.variantSku,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        lineTotal: it.quantity * it.unitPrice,
      };
    });
    const mine = this.store.ordersOfCustomer(customer.id);
    // As in store-data.ts (customerSpend) only what is paid or fulfilled counts, here net of refunds.
    const totalSpent = mine.reduce((sum, o) => {
      const s = this.state(o);
      return s.status === 'paid' || s.status === 'fulfilled' ? sum + o.total - s.refunded : sum;
    }, 0);
    const refundable =
      summary.status === 'paid' || summary.status === 'fulfilled'
        ? order.total - summary.refunded
        : 0;
    return {
      ...summary,
      subtotal: order.subtotal,
      discount: order.discount,
      ...(order.discountCode ? { discountCode: order.discountCode } : {}),
      shipping: order.shipping,
      tax: order.tax,
      net: order.total - summary.refunded,
      refundable,
      lines,
      customer: {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        country: customer.country,
        ordersCount: mine.length,
        totalSpent,
      },
      shippingAddress: shippingAddressFor(order, customer),
      events: [
        ...baseEvents(this.store.generatedOrder(order.id) ?? order, Date.parse(this.store.current().generatedAt)),
        ...this.store.orderEvents(order.id),
      ],
    };
  }

  private filter(q: Omit<OrderQuery, 'sort' | 'page' | 'pageSize'>): OrderSummary[] {
    const term = q.search.trim().toLowerCase().replace(/^#/, '');
    const days = ORDER_PERIODS.find((p) => p.value === q.period)?.days ?? null;
    const since = days === null ? 0 : Date.now() - days * DAY;
    const out: OrderSummary[] = [];
    for (const order of this.store.current().orders) {
      if (q.customerId && order.customerId !== q.customerId) continue;
      if (q.channel !== 'all' && order.channel !== q.channel) continue;
      if (since && Date.parse(order.createdAt) < since) continue;
      const s = this.summary(order);
      if (!matchesTab(s.status, q.tab)) continue;
      if (
        term &&
        !(
          String(s.number).includes(term) ||
          s.customerName.toLowerCase().includes(term) ||
          s.customerEmail.includes(term)
        )
      )
        continue;
      out.push(s);
    }
    return out;
  }

  private sort(list: OrderSummary[], { sort }: Pick<OrderQuery, 'sort'>): OrderSummary[] {
    const dir = sort.direction === 'asc' ? 1 : -1;
    // On equal value the order number decides, so the row order is stable.
    return [...list].sort((a, b) => {
      const diff =
        sort.field === 'total' ? a.total - b.total : a.createdAt.localeCompare(b.createdAt);
      return (diff || a.number - b.number) * dir;
    });
  }
}

const matchesTab = (status: OrderStatus, tab: OrderTab): boolean =>
  TAB_STATUS[tab] === null || TAB_STATUS[tab] === status;

/** Why an order cannot be shipped; null if it can. */
function fulfillConflict({ status }: OrderState): string | null {
  switch (status) {
    case 'paid':
      return null;
    case 'pending':
      return "This order isn't paid yet, so it can't be fulfilled.";
    case 'fulfilled':
      return 'This order has already been fulfilled.';
    case 'cancelled':
      return "This order was cancelled and can't be fulfilled.";
    case 'refunded':
      return "This order was refunded and can't be fulfilled.";
  }
}

function refundConflict({ status }: OrderState): string | null {
  switch (status) {
    case 'paid':
    case 'fulfilled':
      return null;
    case 'pending':
      return "This order isn't paid yet, so there is nothing to refund.";
    case 'cancelled':
      return "A cancelled order can't be refunded.";
    case 'refunded':
      return 'This order has already been fully refunded.';
  }
}

function cancelConflict({ status }: OrderState): string | null {
  switch (status) {
    case 'pending':
    case 'paid':
      return null;
    case 'fulfilled':
      return "This order has already been shipped and can't be cancelled. Refund it instead.";
    case 'cancelled':
      return 'This order is already cancelled.';
    case 'refunded':
      return "This order was refunded and can't be cancelled.";
  }
}
