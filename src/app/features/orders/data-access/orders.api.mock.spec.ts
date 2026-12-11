import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { useInstantMocks } from '../../../../testing/mock-latency';
import { signInForTest } from '../../../../testing/session';
import { AccessService } from '../../../core/auth/access.service';
import { UserRole } from '../../../core/auth/auth.models';
import { customerSpend, getStoreData } from '../../../core/mock/store-data';
import { MockOrdersApi } from './orders.api.mock';
import { OrderQuery, OrderSummary } from './orders.models';

const query = (changes: Partial<OrderQuery> = {}): OrderQuery => ({
  tab: 'all',
  search: '',
  customerId: '',
  channel: 'all',
  period: 'all',
  sort: { field: 'createdAt', direction: 'desc' },
  page: 1,
  pageSize: 10,
  ...changes,
});

const fulfillRequest = { carrier: 'DHL', trackingNumber: '1234567890', notifyCustomer: true };

describe('MockOrdersApi', () => {
  useInstantMocks();
  let api: MockOrdersApi;

  const setup = (role: UserRole = 'owner') => {
    TestBed.resetTestingModule();
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [MockOrdersApi, signInForTest(role)] });
    api = TestBed.inject(MockOrdersApi);
  };
  beforeEach(() => setup());
  afterEach(() => localStorage.clear());

  const status = (call: Promise<unknown>) =>
    call.then(
      () => 0,
      (e: { status: number }) => e.status,
    );
  const message = (call: Promise<unknown>) =>
    call.then(
      () => '',
      (e: Error) => e.message,
    );
  const firstOf = async (changes: Partial<OrderQuery>): Promise<OrderSummary> =>
    (await firstValueFrom(api.list(query({ pageSize: 50, ...changes })))).items[0];

  describe('list', () => {
    it('paginates and agrees with the store data', async () => {
      const first = await firstValueFrom(api.list(query()));
      const second = await firstValueFrom(api.list(query({ page: 2 })));
      expect(first.items).toHaveLength(10);
      expect(first.total).toBe(getStoreData().orders.length);
      expect(second.items[0].id).not.toBe(first.items[0].id);
    });

    it('counts every tab and the counts add up to the total', async () => {
      const { counts, total } = await firstValueFrom(api.list(query()));
      expect(counts.all).toBe(total);
      expect(
        counts.unfulfilled + counts.unpaid + counts.fulfilled + counts.refunded + counts.cancelled,
      ).toBe(total);
      const orders = getStoreData().orders;
      expect(counts.fulfilled).toBe(orders.filter((o) => o.status === 'fulfilled').length);
      expect(counts.unfulfilled).toBe(orders.filter((o) => o.status === 'paid').length);
    });

    it('filters by customer', async () => {
      const orders = getStoreData().orders;
      const customerId = orders[0].customerId;
      const page = await firstValueFrom(api.list(query({ customerId, pageSize: 50 })));
      expect(page.total).toBe(orders.filter((o) => o.customerId === customerId).length);
      expect(page.items.every((o) => o.customerEmail === page.items[0].customerEmail)).toBe(true);
    });

    it('filters by tab and keeps the counts of the other tabs', async () => {
      const all = await firstValueFrom(api.list(query()));
      const page = await firstValueFrom(api.list(query({ tab: 'refunded', pageSize: 50 })));
      expect(page.total).toBe(all.counts.refunded);
      expect(page.items.every((o) => o.status === 'refunded')).toBe(true);
      expect(page.counts).toEqual(all.counts);
      const unpaid = await firstValueFrom(api.list(query({ tab: 'unpaid', pageSize: 50 })));
      expect(unpaid.items.every((o) => o.paymentStatus === 'pending')).toBe(true);
    });

    it('searches by order number, with or without #, name and email', async () => {
      const target = await firstOf({});
      for (const search of [String(target.number), `#${target.number}`]) {
        const found = await firstValueFrom(api.list(query({ search })));
        expect(found.items.map((o) => o.number)).toContain(target.number);
      }
      const byName = await firstValueFrom(
        api.list(query({ search: target.customerName.toUpperCase(), pageSize: 50 })),
      );
      expect(byName.items.length).toBeGreaterThan(0);
      expect(byName.items.every((o) => o.customerName === target.customerName)).toBe(true);
      const byEmail = await firstValueFrom(api.list(query({ search: target.customerEmail })));
      expect(byEmail.items.every((o) => o.customerEmail === target.customerEmail)).toBe(true);
      expect((await firstValueFrom(api.list(query({ search: 'zzzz-no-match' })))).total).toBe(0);
    });

    it('filters by channel and period', async () => {
      const pos = await firstValueFrom(api.list(query({ channel: 'pos', pageSize: 50 })));
      expect(pos.total).toBeGreaterThan(0);
      expect(pos.items.every((o) => o.channel === 'pos')).toBe(true);
      const all = await firstValueFrom(api.list(query()));
      const week = await firstValueFrom(api.list(query({ period: '7d' })));
      const month = await firstValueFrom(api.list(query({ period: '30d' })));
      expect(week.total).toBeGreaterThan(0);
      expect(week.total).toBeLessThan(month.total);
      expect(month.total).toBeLessThan(all.total);
      const cutoff = Date.now() - 7 * 86_400_000;
      expect(week.items.every((o) => Date.parse(o.createdAt) >= cutoff)).toBe(true);
    });

    it('sorts by date and by total in both directions', async () => {
      const newest = await firstValueFrom(api.list(query({ pageSize: 50 })));
      const dates = newest.items.map((o) => o.createdAt);
      expect(dates).toEqual([...dates].sort().reverse());
      const oldest = await firstValueFrom(
        api.list(query({ sort: { field: 'createdAt', direction: 'asc' } })),
      );
      expect(oldest.items[0].number).toBe(1001);
      const high = await firstValueFrom(
        api.list(query({ sort: { field: 'total', direction: 'desc' }, pageSize: 50 })),
      );
      const totals = high.items.map((o) => o.total);
      expect(totals).toEqual([...totals].sort((a, b) => b - a));
      const low = await firstValueFrom(
        api.list(query({ sort: { field: 'total', direction: 'asc' } })),
      );
      expect(low.items[0].total).toBeLessThanOrEqual(low.items[1].total);
    });

    it('exports every filtered order, ignoring the paging', async () => {
      const rows = await firstValueFrom(api.export({ ...query({ tab: 'cancelled' }) }));
      expect(rows).toHaveLength((await firstValueFrom(api.list(query()))).counts.cancelled);
    });
  });

  describe('get', () => {
    it('returns lines, totals, customer, address and history that agree with the store data', async () => {
      const summary = await firstOf({ tab: 'fulfilled' });
      const detail = await firstValueFrom(api.get(summary.id));
      const order = getStoreData().orders.find((o) => o.id === summary.id)!;
      expect(detail.lines).toHaveLength(order.items.length);
      expect(detail.lines[0].productName).toBeTruthy();
      expect(detail.lines[0].variantTitle).toBeTruthy();
      expect(detail.lines.reduce((s, l) => s + l.lineTotal, 0)).toBe(order.subtotal);
      expect(detail.subtotal - detail.discount + detail.shipping + detail.tax).toBe(detail.total);
      expect(detail.net).toBe(detail.total);
      expect(detail.refundable).toBe(detail.total);
      expect(detail.shippingAddress.country).toBe(order.shippingCountry);
      expect(detail.shippingAddress.postalCode).toBeTruthy();
      expect(detail.events.map((e) => e.type)).toEqual(
        expect.arrayContaining(['created', 'paid', 'fulfilled']),
      );
      const shipped = detail.events.find((e) => e.type === 'fulfilled')!;
      expect(shipped.carrier).toBeTruthy();
      expect(shipped.trackingNumber).toBeTruthy();
    });

    it('computes the customer summary like customerSpend', async () => {
      const summary = await firstOf({ tab: 'fulfilled' });
      const detail = await firstValueFrom(api.get(summary.id));
      const spend = customerSpend().get(detail.customer.id)!;
      expect(detail.customer.ordersCount).toBe(spend.orders);
      expect(detail.customer.totalSpent).toBe(spend.totalSpent);
    });

    it('generates the same address and history every time', async () => {
      const summary = await firstOf({ tab: 'refunded' });
      const a = await firstValueFrom(api.get(summary.id));
      const b = await firstValueFrom(api.get(summary.id));
      expect(a.shippingAddress).toEqual(b.shippingAddress);
      expect(a.events).toEqual(b.events);
      expect(a.events.some((e) => e.type === 'refunded' && e.amount === a.total)).toBe(true);
      expect(a.refundable).toBe(0);
    });

    it('answers 404 for an unknown order', async () => {
      expect(await status(firstValueFrom(api.get('ord_nope')))).toBe(404);
    });
  });

  describe('fulfill', () => {
    it('moves a paid order to fulfilled and records carrier and tracking', async () => {
      const paid = await firstOf({ tab: 'unfulfilled' });
      const detail = await firstValueFrom(api.fulfill(paid.id, fulfillRequest));
      expect(detail.status).toBe('fulfilled');
      expect(detail.paymentStatus).toBe('paid');
      const event = detail.events.at(-1)!;
      expect(event).toMatchObject({
        type: 'fulfilled',
        carrier: 'DHL',
        trackingNumber: '1234567890',
        notifiedCustomer: true,
      });
      const counts = (await firstValueFrom(api.list(query()))).counts;
      expect(counts.unfulfilled).toBe(
        getStoreData().orders.filter((o) => o.status === 'paid').length - 1,
      );
    });

    it('answers 409 for unpaid, cancelled, refunded and already fulfilled orders', async () => {
      for (const tab of ['unpaid', 'cancelled', 'refunded', 'fulfilled'] as const) {
        const order = await firstOf({ tab });
        expect(await status(firstValueFrom(api.fulfill(order.id, fulfillRequest)))).toBe(409);
      }
      expect(
        await message(
          firstValueFrom(api.fulfill((await firstOf({ tab: 'unpaid' })).id, fulfillRequest)),
        ),
      ).toContain("isn't paid");
    });

    it('answers 422 without carrier or tracking, and 404 for an unknown order', async () => {
      const paid = await firstOf({ tab: 'unfulfilled' });
      expect(
        await status(
          firstValueFrom(api.fulfill(paid.id, { ...fulfillRequest, trackingNumber: '  ' })),
        ),
      ).toBe(422);
      expect(
        await status(firstValueFrom(api.fulfill(paid.id, { ...fulfillRequest, carrier: '' }))),
      ).toBe(422);
      expect(await status(firstValueFrom(api.fulfill('ord_nope', fulfillRequest)))).toBe(404);
      expect((await firstValueFrom(api.get(paid.id))).status).toBe('paid');
    });
  });

  describe('refund', () => {
    it('refunds partially and then fully across several refunds', async () => {
      const order = await firstOf({ tab: 'fulfilled' });
      const total = order.total;
      let detail = await firstValueFrom(
        api.refund(order.id, { amount: 1000, reason: 'Damaged', restock: false }),
      );
      expect(detail).toMatchObject({
        status: 'fulfilled',
        paymentStatus: 'paid',
        refunded: 1000,
        net: total - 1000,
        refundable: total - 1000,
      });
      expect(detail.events.at(-1)).toMatchObject({
        type: 'refunded',
        amount: 1000,
        reason: 'Damaged',
        restocked: false,
      });
      expect(detail.events.at(-1)!.message).toContain('Partially refunded');

      detail = await firstValueFrom(
        api.refund(order.id, { amount: total - 1000, reason: '', restock: true }),
      );
      expect(detail).toMatchObject({
        status: 'refunded',
        paymentStatus: 'refunded',
        refunded: total,
        net: 0,
        refundable: 0,
      });
      expect(detail.events.filter((e) => e.type === 'refunded')).toHaveLength(2);
      expect(
        await status(
          firstValueFrom(api.refund(order.id, { amount: 1, reason: '', restock: false })),
        ),
      ).toBe(409);
    });

    it('can refund a paid, not yet shipped order', async () => {
      const order = await firstOf({ tab: 'unfulfilled' });
      const detail = await firstValueFrom(
        api.refund(order.id, { amount: order.total, reason: '', restock: true }),
      );
      expect(detail.status).toBe('refunded');
    });

    it('answers 422 for amounts that are zero, negative, fractional or above what is left', async () => {
      const order = await firstOf({ tab: 'fulfilled' });
      for (const amount of [0, -5, 10.5]) {
        expect(
          await status(
            firstValueFrom(api.refund(order.id, { amount, reason: '', restock: false })),
          ),
        ).toBe(422);
      }
      expect(
        await status(
          firstValueFrom(
            api.refund(order.id, { amount: order.total + 1, reason: '', restock: false }),
          ),
        ),
      ).toBe(422);
      await firstValueFrom(
        api.refund(order.id, { amount: order.total - 100, reason: '', restock: false }),
      );
      const over = await message(
        firstValueFrom(api.refund(order.id, { amount: 101, reason: '', restock: false })),
      );
      expect(over).toContain('€1.00');
    });

    it('answers 409 for unpaid, cancelled and refunded orders', async () => {
      for (const tab of ['unpaid', 'cancelled', 'refunded'] as const) {
        const order = await firstOf({ tab });
        expect(
          await status(
            firstValueFrom(api.refund(order.id, { amount: 100, reason: '', restock: false })),
          ),
        ).toBe(409);
      }
    });
  });

  describe('cancel', () => {
    it('cancels an unpaid order and voids the payment', async () => {
      const order = await firstOf({ tab: 'unpaid' });
      const detail = await firstValueFrom(
        api.cancel(order.id, { reason: 'Customer asked', restock: true }),
      );
      expect(detail).toMatchObject({
        status: 'cancelled',
        paymentStatus: 'voided',
        refunded: 0,
        refundable: 0,
      });
      expect(detail.events.at(-1)).toMatchObject({
        type: 'cancelled',
        reason: 'Customer asked',
        restocked: true,
      });
    });

    it('cancels a paid order and refunds what is left', async () => {
      const order = await firstOf({ tab: 'unfulfilled' });
      await firstValueFrom(api.refund(order.id, { amount: 500, reason: '', restock: false }));
      const detail = await firstValueFrom(api.cancel(order.id, { reason: '', restock: false }));
      expect(detail).toMatchObject({
        status: 'cancelled',
        paymentStatus: 'refunded',
        refunded: order.total,
        net: 0,
      });
      expect(detail.events.at(-1)!.message).toContain('refunded');
    });

    it('answers 409 for shipped, cancelled and refunded orders', async () => {
      for (const tab of ['fulfilled', 'cancelled', 'refunded'] as const) {
        const order = await firstOf({ tab });
        expect(
          await status(firstValueFrom(api.cancel(order.id, { reason: '', restock: false }))),
        ).toBe(409);
      }
    });
  });

  describe('fulfillMany', () => {
    it('fulfils the paid orders and skips the rest with a reason', async () => {
      const paid = (
        await firstValueFrom(api.list(query({ tab: 'unfulfilled', pageSize: 50 })))
      ).items.slice(0, 2);
      const unpaid = await firstOf({ tab: 'unpaid' });
      const cancelled = await firstOf({ tab: 'cancelled' });
      const result = await firstValueFrom(
        api.fulfillMany([...paid.map((o) => o.id), unpaid.id, cancelled.id, 'ord_nope']),
      );
      expect(result.fulfilled).toEqual(paid.map((o) => o.id));
      expect(result.skipped.map((s) => s.id)).toEqual([unpaid.id, cancelled.id, 'ord_nope']);
      expect(result.skipped.every((s) => s.reason.length > 0)).toBe(true);
      const detail = await firstValueFrom(api.get(paid[0].id));
      expect(detail.status).toBe('fulfilled');
      expect(detail.events.at(-1)!.trackingNumber).toBeTruthy();
    });
  });

  describe('permissions', () => {
    it('a staff member can fulfil and cancel but not refund', async () => {
      setup('staff');
      const [a, b] = (await firstValueFrom(api.list(query({ tab: 'unfulfilled', pageSize: 50 }))))
        .items;
      expect(await status(firstValueFrom(api.fulfill(a.id, fulfillRequest)))).toBe(0);
      expect(await status(firstValueFrom(api.cancel(b.id, { reason: '', restock: false })))).toBe(
        0,
      );
      const shipped = await firstOf({ tab: 'fulfilled' });
      expect(
        await status(
          firstValueFrom(api.refund(shipped.id, { amount: 100, reason: '', restock: false })),
        ),
      ).toBe(403);
    });

    it('a viewer gets 403 on every action but can read', async () => {
      const paid = await firstOf({ tab: 'unfulfilled' });
      TestBed.inject(AccessService).setPreview('viewer');
      expect(await status(firstValueFrom(api.fulfill(paid.id, fulfillRequest)))).toBe(403);
      expect(
        await status(
          firstValueFrom(api.refund(paid.id, { amount: 100, reason: '', restock: false })),
        ),
      ).toBe(403);
      expect(
        await status(firstValueFrom(api.cancel(paid.id, { reason: '', restock: false }))),
      ).toBe(403);
      expect(await status(firstValueFrom(api.fulfillMany([paid.id])))).toBe(403);
      expect(await status(firstValueFrom(api.get(paid.id)))).toBe(0);
      expect((await firstValueFrom(api.list(query()))).items.length).toBeGreaterThan(0);
    });

    it('an admin can refund', async () => {
      setup('admin');
      const shipped = await firstOf({ tab: 'fulfilled' });
      expect(
        await status(
          firstValueFrom(api.refund(shipped.id, { amount: 100, reason: '', restock: false })),
        ),
      ).toBe(0);
    });
  });

  it('keeps the changes after a reload (localStorage mock.store)', async () => {
    const paid = await firstOf({ tab: 'unfulfilled' });
    await firstValueFrom(api.fulfill(paid.id, fulfillRequest));
    expect(localStorage.getItem('emporia.mock.store')).toContain(paid.id);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [MockOrdersApi, signInForTest('owner')] });
    const again = TestBed.inject(MockOrdersApi);
    const detail = await firstValueFrom(again.get(paid.id));
    expect(detail.status).toBe('fulfilled');
    expect(detail.events.at(-1)!.trackingNumber).toBe('1234567890');
  });

  it("updates the customer's total spent after a refund", async () => {
    const order = await firstOf({ tab: 'fulfilled' });
    const before = (await firstValueFrom(api.get(order.id))).customer.totalSpent;
    const detail = await firstValueFrom(
      api.refund(order.id, { amount: 700, reason: '', restock: false }),
    );
    expect(detail.customer.totalSpent).toBe(before - 700);
  });
});
