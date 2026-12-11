import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { useInstantMocks } from '../../../../testing/mock-latency';
import { signInForTest } from '../../../../testing/session';
import { UserRole } from '../../../core/auth/auth.models';
import { getStoreData, isRevenueOrder, refundedOf } from '../../../core/mock/store-data';
import { StoreState } from '../../../core/mock/store-state';
import { discountStatus } from '../../../core/store/store.models';
import { MockDiscountsApi } from './discounts.api.mock';
import { DISCOUNT_TABS, DiscountInput, DiscountQuery } from './discounts.models';

const query = (changes: Partial<DiscountQuery> = {}): DiscountQuery => ({
  tab: 'all',
  search: '',
  sort: { field: 'code', direction: 'asc' },
  page: 1,
  pageSize: 100,
  ...changes,
});

const input = (changes: Partial<DiscountInput> = {}): DiscountInput => ({
  code: 'AUTUMN15',
  type: 'percent',
  value: 15,
  scope: 'all',
  categories: [],
  productIds: [],
  minSubtotal: null,
  minQuantity: null,
  usageLimit: null,
  oncePerCustomer: false,
  startsAt: '2026-11-20T00:00:00.000Z',
  endsAt: '2026-12-01T23:59:59.999Z',
  ...changes,
});

describe('MockDiscountsApi', () => {
  useInstantMocks();
  let api: MockDiscountsApi;

  const setup = (role: UserRole = 'owner') => {
    TestBed.resetTestingModule();
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [MockDiscountsApi, signInForTest(role)] });
    api = TestBed.inject(MockDiscountsApi);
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
  const list = (changes: Partial<DiscountQuery> = {}) => firstValueFrom(api.list(query(changes)));

  describe('list', () => {
    it('lists every generated code and counts each tab', async () => {
      const page = await list();
      expect(page.total).toBe(getStoreData().discounts.length);
      let sum = 0;
      for (const t of DISCOUNT_TABS.filter((t) => t.value !== 'all')) {
        const n = page.items.filter((d) => d.status === t.value).length;
        expect(page.counts[t.value]).toBe(n);
        sum += n;
      }
      expect(sum).toBe(page.counts.all);
      expect(page.counts.active).toBeGreaterThan(0);
      expect(page.counts.scheduled).toBeGreaterThan(0);
      expect(page.counts.expired).toBeGreaterThan(0);
      expect(page.counts.disabled).toBeGreaterThan(0);
    });

    it('derives the status from the dates and the disabled flag', async () => {
      const now = Date.now();
      for (const d of (await list()).items) {
        expect(d.status).toBe(discountStatus({ disabled: d.disabled, startsAt: d.startsAt, endsAt: d.endsAt }, now));
      }
    });

    it('filters by tab and by code, keeping the tab counts for the search', async () => {
      const expired = await list({ tab: 'expired' });
      expect(expired.items.every((d) => d.status === 'expired')).toBe(true);
      expect(expired.total).toBe(expired.counts.expired);

      const found = await list({ search: 'black' });
      expect(found.items.length).toBeGreaterThanOrEqual(2);
      expect(found.items.every((d) => d.code.toLowerCase().includes('black'))).toBe(true);
      expect(found.counts.all).toBe(found.items.length);
    });

    it('sorts by code, usage and end date, and paginates', async () => {
      const byCode = (await list()).items.map((d) => d.code);
      expect(byCode).toEqual([...byCode].sort((a, b) => a.localeCompare(b)));
      const usage = (await list({ sort: { field: 'usage', direction: 'desc' } })).items.map((d) => d.usageCount);
      expect(usage).toEqual([...usage].sort((a, b) => b - a));
      const ends = (await list({ sort: { field: 'ends', direction: 'asc' } })).items;
      expect(ends[ends.length - 1].endsAt).toBeNull();
      const second = await list({ page: 2, pageSize: 5 });
      expect(second.items).toHaveLength(5);
      expect(second.total).toBe(getStoreData().discounts.length);
    });

    it('takes usage, revenue and discount given from the orders that use the code', async () => {
      const orders = TestBed.inject(StoreState).current().orders;
      for (const d of (await list()).items) {
        const used = orders.filter((o) => o.discountCode === d.code);
        expect(d.usageCount).toBe(used.length);
        const paid = used.filter(isRevenueOrder);
        expect(d.revenue).toBe(paid.reduce((s, o) => s + o.total - refundedOf(o), 0));
        expect(d.discountTotal).toBe(paid.reduce((s, o) => s + o.discount, 0));
      }
      const busiest = (await list({ sort: { field: 'usage', direction: 'desc' } })).items[0];
      expect(busiest.usageCount).toBeGreaterThan(100);
      expect(busiest.revenue).toBeGreaterThan(0);
    });

    it('a refund lowers the revenue of the code', async () => {
      const state = TestBed.inject(StoreState);
      const order = state.current().orders.find((o) => o.discountCode && o.status === 'paid')!;
      const before = (await firstValueFrom(api.get(order.discountCode!))).revenue;
      state.applyOrderChange(order.id, {
        status: 'paid',
        paymentStatus: 'paid',
        refunded: 1000,
        event: { type: 'refunded', message: 'Refunded', amount: 1000 },
        restock: false,
      });
      expect((await firstValueFrom(api.get(order.discountCode!))).revenue).toBe(before - 1000);
    });
  });

  describe('detail', () => {
    it('returns the stats and the latest orders, newest first', async () => {
      const code = (await list({ sort: { field: 'usage', direction: 'desc' } })).items[0].code;
      const d = await firstValueFrom(api.get(code));
      expect(d.orders).toBe(d.usageCount);
      expect(d.recentOrders).toHaveLength(10);
      const dates = d.recentOrders.map((o) => o.createdAt);
      expect(dates).toEqual([...dates].sort().reverse());
      expect(d.recentOrders.every((o) => o.id.startsWith('ord_') && o.customerName)).toBe(true);
    });

    it('is case insensitive on the code and answers 404 for an unknown one', async () => {
      expect((await firstValueFrom(api.get('welcome10'))).code).toBe('WELCOME10');
      expect(await status(firstValueFrom(api.get('NOPE')))).toBe(404);
    });
  });

  describe('create and update', () => {
    it('creates a scheduled or active code that shows up in the list, with the right status', async () => {
      const future = await firstValueFrom(api.create(input({ startsAt: new Date(Date.now() + 5 * 86_400_000).toISOString(), endsAt: null })));
      expect(future.status).toBe('scheduled');
      const now = await firstValueFrom(
        api.create(input({ code: 'NOW10', startsAt: new Date(Date.now() - 86_400_000).toISOString(), endsAt: null })),
      );
      expect(now.status).toBe('active');
      expect(now.usageCount).toBe(0);
      expect((await list({ search: 'NOW10' })).items).toHaveLength(1);
    });

    it('keeps categories, minimum and limits', async () => {
      const created = await firstValueFrom(
        api.create(input({ scope: 'categories', categories: ['Apparel'], minSubtotal: 5000, usageLimit: 100, oncePerCustomer: true })),
      );
      expect(created.appliesTo).toEqual({ kind: 'categories', categories: ['Apparel'], products: [] });
      expect(created.minSubtotal).toBe(5000);
      expect(created.minQuantity).toBeNull();
      expect(created.usageLimit).toBe(100);
      expect(created.oncePerCustomer).toBe(true);
    });

    it('resolves the names of chosen products', async () => {
      const p = getStoreData().products[3];
      const created = await firstValueFrom(api.create(input({ scope: 'products', productIds: [p.id] })));
      expect(created.appliesTo.products).toEqual([{ id: p.id, name: p.name }]);
      const found = await firstValueFrom(api.searchProducts(p.sku));
      expect(found.some((x) => x.id === p.id)).toBe(true);
    });

    it('answers 409 for a duplicate code, also a generated one', async () => {
      expect(await status(firstValueFrom(api.create(input({ code: 'WELCOME10' }))))).toBe(409);
      await firstValueFrom(api.create(input()));
      expect(await message(firstValueFrom(api.create(input())))).toContain('already exists');
    });

    it('answers 422 for invalid fields', async () => {
      const bad: Partial<DiscountInput>[] = [
        { code: 'ab' },
        { code: 'lower case' },
        { value: 0 },
        { value: 101 },
        { type: 'fixed', value: 0 },
        { type: 'free_shipping', value: 5 },
        { scope: 'categories', categories: [] },
        { scope: 'categories', categories: ['Nope'] },
        { scope: 'products', productIds: [] },
        { minSubtotal: 1000, minQuantity: 2 },
        { minQuantity: 0 },
        { usageLimit: 0 },
        { endsAt: '2026-11-19T00:00:00.000Z' },
        { startsAt: 'oops' },
      ];
      for (const changes of bad) expect(await status(firstValueFrom(api.create(input(changes)))), JSON.stringify(changes)).toBe(422);
      expect((await list({ search: 'AUTUMN15' })).items).toHaveLength(0);
    });

    it('updates a code but never renames it, and the limit cannot go below the uses so far', async () => {
      const used = (await list({ sort: { field: 'usage', direction: 'desc' } })).items[0];
      const current = await firstValueFrom(api.get(used.code));
      const same = input({
        code: used.code,
        type: used.type,
        value: used.value,
        startsAt: used.startsAt,
        endsAt: used.endsAt,
        usageLimit: used.usageCount + 50,
      });
      const updated = await firstValueFrom(api.update(used.code, same));
      expect(updated.usageLimit).toBe(used.usageCount + 50);
      expect(updated.usageCount).toBe(current.usageCount);
      expect(await status(firstValueFrom(api.update(used.code, { ...same, usageLimit: 1 })))).toBe(422);
      expect(await status(firstValueFrom(api.update(used.code, { ...same, code: 'OTHER1' })))).toBe(422);
      expect(await status(firstValueFrom(api.update('NOPE', input({ code: 'NOPE' }))))).toBe(404);
    });
  });

  describe('disable, enable and delete', () => {
    it('disabling wins over the dates and enabling brings the date-based status back', async () => {
      const d = await firstValueFrom(api.setDisabled('WELCOME10', true));
      expect(d.status).toBe('disabled');
      expect((await list({ tab: 'disabled' })).items.map((x) => x.code)).toContain('WELCOME10');
      expect((await firstValueFrom(api.setDisabled('WELCOME10', false))).status).toBe('active');
    });

    it('works in bulk and reports what was skipped', async () => {
      const done = await firstValueFrom(api.bulk('disable', ['WELCOME10', 'FREESHIP', 'NOPE']));
      expect(done.done).toEqual(['WELCOME10', 'FREESHIP']);
      expect(done.skipped).toEqual([{ code: 'NOPE', reason: expect.stringContaining('no longer exists') }]);
      const before = (await list()).counts.disabled;
      await firstValueFrom(api.bulk('enable', ['WELCOME10', 'FREESHIP']));
      expect((await list()).counts.disabled).toBe(before - 2);
      expect(await status(firstValueFrom(api.bulk('disable', [])))).toBe(422);
    });

    it('deletes codes (orders keep theirs) and answers 404 afterwards', async () => {
      const orders = getStoreData().orders.filter((o) => o.discountCode === 'WELCOME10').length;
      await firstValueFrom(api.bulk('delete', ['WELCOME10']));
      expect(await status(firstValueFrom(api.get('WELCOME10')))).toBe(404);
      expect((await list()).total).toBe(getStoreData().discounts.length - 1);
      expect(TestBed.inject(StoreState).current().orders.filter((o) => o.discountCode === 'WELCOME10')).toHaveLength(orders);
      await firstValueFrom(api.delete('FREESHIP'));
      expect(await status(firstValueFrom(api.delete('FREESHIP')))).toBe(404);
    });

    it('persists across a reload of the state', async () => {
      await firstValueFrom(api.create(input()));
      await firstValueFrom(api.setDisabled('FREESHIP', true));
      await firstValueFrom(api.delete('WELCOME10'));
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [MockDiscountsApi, signInForTest('owner')] });
      api = TestBed.inject(MockDiscountsApi);
      const codes = (await list()).items.map((d) => d.code);
      expect(codes).toContain('AUTUMN15');
      expect(codes).not.toContain('WELCOME10');
      expect((await firstValueFrom(api.get('FREESHIP'))).disabled).toBe(true);
    });
  });

  describe('permissions', () => {
    for (const role of ['admin', 'owner'] as const) {
      it(`${role} can manage`, async () => {
        setup(role);
        expect((await firstValueFrom(api.create(input()))).code).toBe('AUTUMN15');
      });
    }
    for (const role of ['staff', 'viewer'] as const) {
      it(`${role} reads but gets 403 on every change`, async () => {
        setup(role);
        expect((await list()).total).toBeGreaterThan(0);
        expect((await firstValueFrom(api.get('WELCOME10'))).code).toBe('WELCOME10');
        expect(await status(firstValueFrom(api.create(input())))).toBe(403);
        expect(await status(firstValueFrom(api.update('WELCOME10', input({ code: 'WELCOME10' }))))).toBe(403);
        expect(await status(firstValueFrom(api.setDisabled('WELCOME10', true)))).toBe(403);
        expect(await status(firstValueFrom(api.delete('WELCOME10')))).toBe(403);
        expect(await status(firstValueFrom(api.bulk('delete', ['WELCOME10'])))).toBe(403);
      });
    }
  });
});
