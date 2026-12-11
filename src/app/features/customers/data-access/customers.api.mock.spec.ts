import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { useInstantMocks } from '../../../../testing/mock-latency';
import { signInForTest } from '../../../../testing/session';
import { UserRole } from '../../../core/auth/auth.models';
import { getStoreData, isRevenueOrder, refundedOf } from '../../../core/mock/store-data';
import { StoreState } from '../../../core/mock/store-state';
import { Order } from '../../../core/store/store.models';
import { MockOrdersApi } from '../../orders/data-access/orders.api.mock';
import { MockCustomersApi } from './customers.api.mock';
import { CUSTOMER_RULES, CUSTOMER_TABS, CustomerQuery, CustomerSummary } from './customers.models';

const DAY = 86_400_000;

const query = (changes: Partial<CustomerQuery> = {}): CustomerQuery => ({
  tab: 'all',
  search: '',
  country: 'all',
  sort: { field: 'name', direction: 'asc' },
  page: 1,
  pageSize: 10,
  ...changes,
});

describe('MockCustomersApi', () => {
  useInstantMocks();
  let api: MockCustomersApi;

  const setup = (role: UserRole = 'owner') => {
    TestBed.resetTestingModule();
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [MockCustomersApi, MockOrdersApi, signInForTest(role)] });
    api = TestBed.inject(MockCustomersApi);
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
  const list = (changes: Partial<CustomerQuery> = {}) => firstValueFrom(api.list(query(changes)));
  const all = async (changes: Partial<CustomerQuery> = {}): Promise<CustomerSummary[]> => {
    const { items } = await list({ pageSize: 1000, ...changes });
    return items;
  };

  /** Orders of a customer from the current state. */
  const ordersOf = (id: string): Order[] => TestBed.inject(StoreState).ordersOfCustomer(id);

  describe('list', () => {
    it('paginates the customers and counts every segment', async () => {
      const page = await list();
      const customers = getStoreData().customers;
      expect(page.items).toHaveLength(10);
      expect(page.total).toBe(customers.length);
      expect(page.counts.all).toBe(customers.length);
      expect(page.counts.subscribed).toBe(customers.filter((c) => c.marketingOptIn).length);
      expect(Object.keys(page.counts).sort()).toEqual(CUSTOMER_TABS.map((t) => t.value).sort());
      expect((await list({ page: 2 })).items[0].id).not.toBe(page.items[0].id);
    });

    it('orders, total spent and last order come from the orders, refunds included', async () => {
      for (const c of (await all()).slice(0, 80)) {
        const mine = ordersOf(c.id);
        expect(c.orders).toBe(mine.length);
        expect(c.totalSpent).toBe(mine.filter(isRevenueOrder).reduce((sum, o) => sum + o.total - refundedOf(o), 0));
        const last = mine.map((o) => o.createdAt).sort().at(-1) ?? null;
        expect(c.lastOrderAt).toBe(last);
      }
    });

    it('segments follow the rules and the tab counts match the filtered lists', async () => {
      const rows = await all();
      const now = Date.now();
      const first = (c: CustomerSummary) => ordersOf(c.id).map((o) => o.createdAt).sort()[0];
      for (const c of rows) {
        const has = (s: string) => (c.segments as string[]).includes(s);
        expect(has('new')).toBe(c.orders > 0 && now - Date.parse(first(c)) < CUSTOMER_RULES.newDays * DAY);
        expect(has('returning')).toBe(c.orders >= 2);
        expect(has('at_risk')).toBe(c.orders >= 2 && now - Date.parse(c.lastOrderAt!) >= CUSTOMER_RULES.atRiskDays * DAY);
        expect(has('subscribed')).toBe(c.marketingOptIn);
        expect(has('vip') && c.totalSpent > 0).toBe(has('vip'));
      }
      const page = await list();
      for (const tab of CUSTOMER_TABS) {
        const filtered = await all({ tab: tab.value });
        expect(filtered).toHaveLength(page.counts[tab.value]);
      }
      // Every segment has someone: the test data shows them all.
      for (const tab of CUSTOMER_TABS) expect(page.counts[tab.value]).toBeGreaterThan(0);
    });

    it('VIP are the top 5% by spend and all spend at least the threshold', async () => {
      const page = await list();
      const rows = await all();
      const spenders = rows.filter((r) => r.totalSpent > 0);
      const vips = rows.filter((r) => r.segments.includes('vip'));
      expect(page.counts.vip).toBe(vips.length);
      expect(vips.length).toBeGreaterThanOrEqual(Math.ceil(spenders.length * CUSTOMER_RULES.vipShare));
      expect(vips.length).toBeLessThan(spenders.length * 0.1);
      const min = Math.min(...vips.map((v) => v.totalSpent));
      expect(page.vipThreshold).toBe(min);
      expect(spenders.filter((s) => s.totalSpent > min).every((s) => s.segments.includes('vip'))).toBe(true);
    });

    it('searches by name or email ignoring case, and filters by country', async () => {
      const target = getStoreData().customers[7];
      const byName = await all({ search: target.name.toUpperCase() });
      expect(byName.map((c) => c.id)).toContain(target.id);
      const byEmail = await all({ search: target.email });
      expect(byEmail.map((c) => c.id)).toContain(target.id);
      expect(await all({ search: 'zzzz-no-one' })).toEqual([]);

      const de = await all({ country: 'DE' });
      expect(de.length).toBe(getStoreData().customers.filter((c) => c.country === 'DE').length);
      expect(de.every((c) => c.country === 'DE')).toBe(true);
    });

    it('search and country narrow the tab counts too', async () => {
      const page = await list({ country: 'IT', tab: 'vip' });
      const italians = getStoreData().customers.filter((c) => c.country === 'IT').length;
      expect(page.counts.all).toBe(italians);
      expect(page.total).toBe(page.counts.vip);
    });

    it('sorts by name, orders, total spent, last order and customer since in both directions', async () => {
      const rows = await all();
      const check = async (field: CustomerQuery['sort']['field'], pick: (c: CustomerSummary) => number | string) => {
        for (const direction of ['asc', 'desc'] as const) {
          const sorted = await all({ sort: { field, direction } });
          expect(sorted).toHaveLength(rows.length);
          const values = sorted.map(pick);
          for (let i = 1; i < values.length; i++) {
            if (direction === 'asc') expect(values[i - 1] <= values[i]).toBe(true);
            else expect(values[i - 1] >= values[i]).toBe(true);
          }
        }
      };
      await check('orders', (c) => c.orders);
      await check('spent', (c) => c.totalSpent);
      await check('lastOrder', (c) => c.lastOrderAt ?? '');
      await check('since', (c) => c.createdAt);
      const byName = await all({ sort: { field: 'name', direction: 'desc' } });
      expect(byName[0].name.localeCompare(byName[1].name)).toBeGreaterThanOrEqual(0);
    });

    it('exports every customer matching the filters', async () => {
      const exported = await firstValueFrom(api.export({ tab: 'vip', search: '', country: 'all', sort: query().sort }));
      expect(exported).toHaveLength((await list()).counts.vip);
    });

    it('lists the countries with their codes', async () => {
      const countries = await firstValueFrom(api.countries());
      expect(countries).toContain('IT');
      expect(new Set(getStoreData().customers.map((c) => c.country)).size).toBeLessThanOrEqual(countries.length);
    });
  });

  describe('detail', () => {
    const withOrders = () => getStoreData().customers.find((c) => ordersOf(c.id).length >= 3)!;

    it('returns the stats, orders (newest first), address and no notes', async () => {
      const c = withOrders();
      const d = await firstValueFrom(api.get(c.id));
      const mine = ordersOf(c.id);
      expect(d.name).toBe(c.name);
      expect(d.stats.orders).toBe(mine.length);
      expect(d.orders).toHaveLength(mine.length);
      expect(d.orders.map((o) => o.createdAt)).toEqual([...d.orders.map((o) => o.createdAt)].sort().reverse());
      const paid = mine.filter(isRevenueOrder);
      expect(d.stats.averageOrder).toBe(paid.length ? Math.round(d.stats.totalSpent / paid.length) : 0);
      expect(d.address?.name).toBe(c.name);
      expect(d.address?.postalCode).toBeTruthy();
      expect(d.notes).toEqual([]);
      expect(d.tags).toEqual([]);
      // Same customer, same address (deterministic generator).
      expect((await firstValueFrom(api.get(c.id))).address).toEqual(d.address);
    });

    it('answers 404 for an unknown customer', async () => {
      expect(await status(firstValueFrom(api.get('cus_nope')))).toBe(404);
    });

    it('a refund lowers the total spent of the customer', async () => {
      const orders = TestBed.inject(MockOrdersApi);
      const order = getStoreData().orders.find((o) => o.status === 'fulfilled' && o.total > 2000)!;
      const before = await firstValueFrom(api.get(order.customerId));
      await firstValueFrom(orders.refund(order.id, { amount: 1500, reason: '', restock: false }));
      const after = await firstValueFrom(api.get(order.customerId));
      expect(after.stats.totalSpent).toBe(before.stats.totalSpent - 1500);
      expect(after.orders.find((o) => o.id === order.id)!.refunded).toBe(1500);
      expect(after.stats.orders).toBe(before.stats.orders);
      expect((await all()).find((r) => r.id === order.customerId)!.totalSpent).toBe(after.stats.totalSpent);
    });
  });

  describe('edits', () => {
    const target = () => getStoreData().customers[3];

    it('updates name, email and country, and the orders show the new name', async () => {
      const c = target();
      const d = await firstValueFrom(api.update(c.id, { name: '  Zoe Test ', email: 'ZOE@Mail.test', country: 'FR' }));
      expect(d).toMatchObject({ name: 'Zoe Test', email: 'zoe@mail.test', country: 'FR' });
      const orders = TestBed.inject(MockOrdersApi);
      const order = ordersOf(c.id)[0];
      expect((await firstValueFrom(orders.get(order.id))).customer.name).toBe('Zoe Test');
      // The generated data never changes.
      expect(getStoreData().customers[3].name).toBe(c.name);
    });

    it('turns marketing on and off, which moves the customer between the Subscribed counts', async () => {
      const c = getStoreData().customers.find((x) => !x.marketingOptIn)!;
      const before = (await list()).counts.subscribed;
      expect((await firstValueFrom(api.setMarketing(c.id, true))).marketingOptIn).toBe(true);
      expect((await list()).counts.subscribed).toBe(before + 1);
      expect((await firstValueFrom(api.setMarketing(c.id, false))).marketingOptIn).toBe(false);
      expect((await list()).counts.subscribed).toBe(before);
    });

    it('adds and deletes notes with the author, newest first', async () => {
      const c = target();
      await firstValueFrom(api.addNote(c.id, 'First'));
      const d = await firstValueFrom(api.addNote(c.id, '  Second  '));
      expect(d.notes.map((n) => n.text)).toEqual(['Second', 'First']);
      expect(d.notes[0].author).toBe('Alex Morgan');
      const after = await firstValueFrom(api.deleteNote(c.id, d.notes[1].id));
      expect(after.notes.map((n) => n.text)).toEqual(['Second']);
      expect(await status(firstValueFrom(api.deleteNote(c.id, 'note_nope')))).toBe(404);
    });

    it('adds and removes tags (normalised, no duplicates) and shows them in the list', async () => {
      const c = target();
      await firstValueFrom(api.addTag(c.id, ' VIP '));
      const d = await firstValueFrom(api.addTag(c.id, 'vip'));
      expect(d.tags).toEqual(['vip']);
      expect((await all()).find((r) => r.id === c.id)!.tags).toEqual(['vip']);
      expect((await firstValueFrom(api.removeTag(c.id, 'vip'))).tags).toEqual([]);
    });

    it('adds a tag to several customers and skips the missing ones', async () => {
      const [a, b] = getStoreData().customers;
      const result = await firstValueFrom(api.addTagMany({ ids: [a.id, b.id, 'cus_nope'], tag: 'press' }));
      expect(result.done).toEqual([a.id, b.id]);
      expect(result.skipped).toMatchObject([{ id: 'cus_nope' }]);
      expect((await firstValueFrom(api.get(b.id))).tags).toEqual(['press']);
    });

    it('keeps notes, tags and edits after a reload', async () => {
      const c = target();
      await firstValueFrom(api.addNote(c.id, 'Remember me'));
      await firstValueFrom(api.addTag(c.id, 'wholesale'));
      await firstValueFrom(api.update(c.id, { name: 'Kept Name', email: c.email, country: c.country }));
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [MockCustomersApi, MockOrdersApi, signInForTest('owner')] });
      api = TestBed.inject(MockCustomersApi);
      const d = await firstValueFrom(api.get(c.id));
      expect(d).toMatchObject({ name: 'Kept Name', tags: ['wholesale'] });
      expect(d.notes.map((n) => n.text)).toEqual(['Remember me']);
    });
  });

  describe('validation (422) and duplicates (409)', () => {
    const c = () => getStoreData().customers[3];
    const input = (changes = {}) => ({ name: 'Zoe', email: 'zoe@mail.test', country: 'IT', ...changes });

    it('answers 422 with a readable message', async () => {
      expect(await message(firstValueFrom(api.update(c().id, input({ email: 'not-an-email' }))))).toBe('Enter a valid email address.');
      expect(await status(firstValueFrom(api.update(c().id, input({ name: '  ' }))))).toBe(422);
      expect(await status(firstValueFrom(api.update(c().id, input({ country: 'ZZ' }))))).toBe(422);
      expect(await status(firstValueFrom(api.addNote(c().id, '   ')))).toBe(422);
      expect(await status(firstValueFrom(api.addNote(c().id, 'x'.repeat(501))))).toBe(422);
      expect(await status(firstValueFrom(api.addTag(c().id, 'Not Valid!')))).toBe(422);
      expect(await status(firstValueFrom(api.addTagMany({ ids: [c().id], tag: '' })))).toBe(422);
    });

    it('refuses an email used by another customer with 409, ignoring case', async () => {
      const other = getStoreData().customers[5];
      expect(await status(firstValueFrom(api.update(c().id, input({ email: other.email.toUpperCase() }))))).toBe(409);
      expect(await message(firstValueFrom(api.update(c().id, input({ email: other.email }))))).toContain(other.name);
    });

    it('lets a customer keep their own email', async () => {
      expect(await status(firstValueFrom(api.update(c().id, input({ email: c().email }))))).toBe(0);
    });

    it('answers 404 when editing a missing customer', async () => {
      expect(await status(firstValueFrom(api.update('cus_nope', input())))).toBe(404);
      expect(await status(firstValueFrom(api.addNote('cus_nope', 'x')))).toBe(404);
      expect(await status(firstValueFrom(api.addTag('cus_nope', 'vip')))).toBe(404);
      expect(await status(firstValueFrom(api.setMarketing('cus_nope', true)))).toBe(404);
    });

    it('stops at ten tags per customer', async () => {
      for (let i = 0; i < 10; i++) await firstValueFrom(api.addTag(c().id, `tag-${i}`));
      expect(await status(firstValueFrom(api.addTag(c().id, 'one-more')))).toBe(422);
      const result = await firstValueFrom(api.addTagMany({ ids: [c().id], tag: 'one-more' }));
      expect(result.skipped).toHaveLength(1);
    });
  });

  describe('permissions', () => {
    const id = () => getStoreData().customers[3].id;

    it('a viewer can read but every write answers 403', async () => {
      setup('viewer');
      expect((await list()).items).toHaveLength(10);
      expect((await firstValueFrom(api.get(id()))).id).toBe(id());
      expect(await status(firstValueFrom(api.update(id(), { name: 'A', email: 'a@b.test', country: 'IT' })))).toBe(403);
      expect(await status(firstValueFrom(api.setMarketing(id(), true)))).toBe(403);
      expect(await status(firstValueFrom(api.addNote(id(), 'x')))).toBe(403);
      expect(await status(firstValueFrom(api.deleteNote(id(), 'n')))).toBe(403);
      expect(await status(firstValueFrom(api.addTag(id(), 'vip')))).toBe(403);
      expect(await status(firstValueFrom(api.removeTag(id(), 'vip')))).toBe(403);
      expect(await status(firstValueFrom(api.addTagMany({ ids: [id()], tag: 'vip' })))).toBe(403);
    });

    it('staff and admin can write', async () => {
      for (const role of ['staff', 'admin'] as const) {
        setup(role);
        expect((await firstValueFrom(api.addTag(id(), 'press'))).tags).toContain('press');
      }
    });
  });
});
