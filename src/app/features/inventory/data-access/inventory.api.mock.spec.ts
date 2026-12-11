import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { useInstantMocks } from '../../../../testing/mock-latency';
import { signInForTest } from '../../../../testing/session';
import { UserRole } from '../../../core/auth/auth.models';
import { getStoreData, isCommittedOrder } from '../../../core/mock/store-data';
import { StoreState } from '../../../core/mock/store-state';
import { MockNotificationsApi } from '../../../core/notifications/notifications.api.mock';
import { storage } from '../../../core/storage/local-storage';
import { MockOrdersApi } from '../../orders/data-access/orders.api.mock';
import { MockProductsApi } from '../../products/data-access/products.api.mock';
import { MockInventoryApi } from './inventory.api.mock';
import { AdjustInput, InventoryQuery } from './inventory.models';

const query = (changes: Partial<InventoryQuery> = {}): InventoryQuery => ({
  tab: 'all',
  search: '',
  category: 'all',
  product: '',
  sort: { field: 'name', direction: 'asc' },
  page: 1,
  pageSize: 10,
  ...changes,
});

const adjustment = (changes: Partial<AdjustInput> = {}): AdjustInput => ({
  mode: 'add',
  quantity: 5,
  reason: 'received',
  note: '',
  ...changes,
});

describe('MockInventoryApi', () => {
  useInstantMocks();
  let api: MockInventoryApi;

  const setup = (role: UserRole = 'owner') => {
    TestBed.resetTestingModule();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [MockInventoryApi, MockProductsApi, MockOrdersApi, MockNotificationsApi, signInForTest(role)],
    });
    api = TestBed.inject(MockInventoryApi);
  };
  beforeEach(() => setup());
  afterEach(() => localStorage.clear());

  const status = (call: Promise<unknown>) =>
    call.then(
      () => 0,
      (e: { status: number }) => e.status,
    );
  const all = (changes: Partial<InventoryQuery> = {}) =>
    firstValueFrom(api.list(query({ pageSize: 50, ...changes })));
  const variants = () => getStoreData().products.flatMap((p) => p.variants.map((v) => ({ p, v })));
  /** A variant with good stock (neither low nor out) and no pending orders. */
  const healthy = () => variants().find(({ v }) => v.stock > 20)!;

  describe('list', () => {
    it('has one row per variant', async () => {
      const page = await firstValueFrom(api.list(query()));
      expect(page.total).toBe(variants().length);
      expect(page.counts.all).toBe(variants().length);
      expect(page.items).toHaveLength(10);
      const first = page.items[0];
      expect(first).toEqual(
        expect.objectContaining({ sku: expect.any(String), productName: expect.any(String), available: expect.any(Number) }),
      );
    });

    it('splits the tabs into low and out with counts that add up', async () => {
      const page = await all();
      const low = await all({ tab: 'low' });
      const out = await all({ tab: 'out' });
      expect(page.counts.low).toBe(low.total);
      expect(page.counts.out).toBe(out.total);
      expect(low.total).toBeGreaterThan(0);
      expect(low.items.every((i) => i.level === 'low' && i.available > 0 && i.available <= 5)).toBe(true);
      expect(out.items.every((i) => i.available === 0 && i.level === 'out')).toBe(true);
      expect(page.counts.low + page.counts.out).toBeLessThan(page.total);
      expect((await all({ pageSize: 50 })).counts).toEqual(page.counts);
    });

    it('counts ignore the selected tab but follow search and category', async () => {
      const onLow = await all({ tab: 'low', category: 'Footwear' });
      const onAll = await all({ category: 'Footwear' });
      expect(onLow.counts).toEqual(onAll.counts);
      expect(onAll.total).toBe(variants().filter(({ p }) => p.category === 'Footwear').length);
    });

    it('searches by product name, variant title and SKU', async () => {
      const { p, v } = healthy();
      expect((await all({ search: v.sku })).items.map((i) => i.sku)).toContain(v.sku);
      const byName = await all({ search: p.name.toUpperCase() });
      expect(byName.total).toBe(p.variants.length);
      expect((await all({ search: 'zzz-no-match' })).total).toBe(0);
    });

    it('filters by product and names it in the page', async () => {
      const product = getStoreData().products.find((p) => p.variants.length > 1)!;
      const page = await all({ product: product.id });
      expect(page.total).toBe(product.variants.length);
      expect(page.items.every((i) => i.productId === product.id)).toBe(true);
      expect(page.product).toEqual({ id: product.id, name: product.name });
      expect((await all({ product: 'prd_missing' })).product).toBeNull();
    });

    it('sorts by name, available and committed in both directions', async () => {
      const byName = (await all()).items;
      expect(byName.map((i) => i.productName)).toEqual([...byName.map((i) => i.productName)].sort((a, b) => a.localeCompare(b)));
      const avail = (await all({ sort: { field: 'available', direction: 'asc' } })).items.map((i) => i.available);
      expect(avail).toEqual([...avail].sort((a, b) => a - b));
      const committed = (await all({ sort: { field: 'committed', direction: 'desc' } })).items.map((i) => i.committed);
      expect(committed).toEqual([...committed].sort((a, b) => b - a));
      expect(committed[0]).toBeGreaterThan(0);
    });

    it('paginates', async () => {
      const second = await firstValueFrom(api.list(query({ page: 2, pageSize: 25 })));
      const first = await firstValueFrom(api.list(query({ page: 1, pageSize: 25 })));
      expect(second.items).toHaveLength(25);
      expect(second.items[0].sku).not.toBe(first.items[0].sku);
    });

    it('committed counts units in paid orders that are not shipped yet', async () => {
      const paid = getStoreData().orders.filter((o) => o.status === 'paid');
      expect(paid.length).toBeGreaterThan(0);
      const sku = paid[0].items[0].variantSku;
      const expected = paid.flatMap((o) => o.items).filter((it) => it.variantSku === sku).reduce((n, it) => n + it.quantity, 0);
      expect((await all({ search: sku })).items.find((i) => i.sku === sku)!.committed).toBe(expected);
    });

    it('uses the low-stock threshold of the notification preferences', async () => {
      const before = (await all()).counts.low;
      storage.set('mock.notifications', { lowStockThreshold: 60 });
      const page = await all();
      expect(page.lowStockThreshold).toBe(60);
      expect(page.counts.low).toBeGreaterThan(before);
    });

    it('shows incoming stock on some low variants', async () => {
      const incoming = (await all({ pageSize: 50, tab: 'low' })).items.concat((await all({ tab: 'out' })).items).filter((i) => i.incoming);
      expect(incoming.length).toBeGreaterThan(0);
      expect(incoming[0].incoming!.quantity).toBeGreaterThan(0);
      expect(new Date(incoming[0].incoming!.expectedAt).getTime()).toBeGreaterThan(Date.now());
    });

    it('exports every row that matches the filters', async () => {
      const rows = await firstValueFrom(api.export({ ...query({ tab: 'low' }), sort: { field: 'name', direction: 'asc' } }));
      expect(rows).toHaveLength((await all()).counts.low);
    });
  });

  describe('adjust', () => {
    const sku = () => healthy().v.sku;
    const current = async (s: string) => (await all({ search: s })).items.find((i) => i.sku === s)!;

    it('adds, removes and sets the stock', async () => {
      const { v } = healthy();
      expect((await firstValueFrom(api.adjust(v.sku, adjustment({ mode: 'add', quantity: 8 })))).available).toBe(v.stock + 8);
      expect((await firstValueFrom(api.adjust(v.sku, adjustment({ mode: 'remove', quantity: 3, reason: 'damaged' })))).available).toBe(v.stock + 5);
      expect((await firstValueFrom(api.adjust(v.sku, adjustment({ mode: 'set', quantity: 0, reason: 'correction' })))).available).toBe(0);
      expect((await current(v.sku)).level).toBe('out');
    });

    it('shows the new stock in Products too (same state)', async () => {
      const { p, v } = healthy();
      const products = TestBed.inject(MockProductsApi);
      const detail = () => firstValueFrom(products.get(p.id)).then((d) => d.variants.find((x) => x.sku === v.sku)!.stock);
      await firstValueFrom(api.adjust(v.sku, adjustment({ mode: 'set', quantity: 2, reason: 'correction' })));
      expect(await detail()).toBe(2);
      const low = await firstValueFrom(
        products.list({ tab: 'all', search: p.sku, category: 'all', stock: 'low', sort: { field: 'name', direction: 'asc' }, page: 1, pageSize: 10 }),
      );
      expect(low.items.map((i) => i.id)).toContain(p.id);
    });

    it('survives a reload (localStorage)', async () => {
      const { v } = healthy();
      await firstValueFrom(api.adjust(v.sku, adjustment({ mode: 'set', quantity: 3, reason: 'correction' })));
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [MockInventoryApi, signInForTest('owner')] });
      api = TestBed.inject(MockInventoryApi);
      expect((await current(v.sku)).available).toBe(3);
    });

    it('answers 403 to viewers (and to the bulk action)', async () => {
      setup('viewer');
      expect(await status(firstValueFrom(api.adjust(sku(), adjustment())))).toBe(403);
      expect(await status(firstValueFrom(api.addStockMany({ skus: [sku()], quantity: 1, reason: 'received', note: '' })))).toBe(403);
      // Reading stays open.
      expect((await all()).total).toBeGreaterThan(0);
    });

    it.each(['staff', 'admin'] as UserRole[])('lets %s adjust', async (role) => {
      setup(role);
      expect(await status(firstValueFrom(api.adjust(sku(), adjustment())))).toBe(0);
    });

    it('answers 404 for an unknown variant', async () => {
      expect(await status(firstValueFrom(api.adjust('NOPE-1', adjustment())))).toBe(404);
      expect(await status(firstValueFrom(api.history('NOPE-1')))).toBe(404);
    });

    it('answers 422 for invalid quantities, reasons, notes and a negative result', async () => {
      const s = sku();
      const stock = healthy().v.stock;
      expect(await status(firstValueFrom(api.adjust(s, adjustment({ quantity: 0 }))))).toBe(422);
      expect(await status(firstValueFrom(api.adjust(s, adjustment({ quantity: -2 }))))).toBe(422);
      expect(await status(firstValueFrom(api.adjust(s, adjustment({ quantity: 1.5 }))))).toBe(422);
      expect(await status(firstValueFrom(api.adjust(s, adjustment({ quantity: 1_000_000 }))))).toBe(422);
      expect(await status(firstValueFrom(api.adjust(s, adjustment({ mode: 'set', quantity: -1 }))))).toBe(422);
      expect(await status(firstValueFrom(api.adjust(s, adjustment({ mode: 'remove', quantity: stock + 1 }))))).toBe(422);
      expect(await status(firstValueFrom(api.adjust(s, adjustment({ mode: 'set', quantity: stock }))))).toBe(422);
      expect(await status(firstValueFrom(api.adjust(s, adjustment({ reason: 'bogus' as never }))))).toBe(422);
      expect(await status(firstValueFrom(api.adjust(s, adjustment({ mode: 'x' as never }))))).toBe(422);
      expect(await status(firstValueFrom(api.adjust(s, adjustment({ note: 'x'.repeat(201) }))))).toBe(422);
      expect((await current(s)).available).toBe(stock);
    });

    it('keeps the incoming reorder in sync with a "received" correction', async () => {
      const row = (await all({ tab: 'low' })).items.concat((await all({ tab: 'out' })).items).find((i) => i.incoming)!;
      const quantity = row.incoming!.quantity;
      await firstValueFrom(api.adjust(row.sku, adjustment({ quantity: 10 })));
      expect((await current(row.sku)).incoming?.quantity).toBe(quantity - 10);
      await firstValueFrom(api.adjust(row.sku, adjustment({ quantity })));
      expect((await current(row.sku)).incoming).toBeNull();
    });
  });

  describe('addStockMany', () => {
    it('adds the same quantity to several variants and reports unknown SKUs as skipped', async () => {
      const [a, b] = variants().slice(0, 2);
      const result = await firstValueFrom(
        api.addStockMany({ skus: [a.v.sku, b.v.sku, 'NOPE-1', a.v.sku], quantity: 7, reason: 'received', note: 'PO 42' }),
      );
      expect(result.done).toEqual([a.v.sku, b.v.sku]);
      expect(result.skipped).toEqual([{ sku: 'NOPE-1', reason: expect.any(String) }]);
      const h = await firstValueFrom(api.history(a.v.sku));
      expect(h.item.available).toBe(a.v.stock + 7);
      expect(h.movements[0]).toEqual(expect.objectContaining({ kind: 'adjustment', delta: 7, reason: 'received', note: 'PO 42' }));
    });

    it('answers 422 for an invalid quantity', async () => {
      expect(await status(firstValueFrom(api.addStockMany({ skus: ['X'], quantity: 0, reason: 'received', note: '' })))).toBe(422);
    });
  });

  describe('history', () => {
    it('lists the sales of the generated orders, newest first, with their order numbers', async () => {
      const order = getStoreData().orders.find((o) => isCommittedOrder(o) && o.status === 'fulfilled')!;
      const item = order.items[0];
      const h = await firstValueFrom(api.history(item.variantSku));
      const sale = h.movements.find((m) => m.orderId === order.id)!;
      expect(sale).toEqual(expect.objectContaining({ kind: 'sale', orderNumber: order.number, user: null }));
      expect(sale.delta).toBe(-order.items.filter((it) => it.variantSku === item.variantSku).reduce((n, it) => n + it.quantity, 0));
      const dates = h.movements.map((m) => m.at);
      expect(dates).toEqual([...dates].sort((a, b) => b.localeCompare(a)));
    });

    it('starting stock plus every movement adds up to the stock now', async () => {
      const orders = TestBed.inject(MockOrdersApi);
      // A variant with few movements: the history shows at most `historyMax` rows.
      const sold = new Map<string, number>();
      for (const o of getStoreData().orders) for (const it of o.items) sold.set(it.variantSku, (sold.get(it.variantSku) ?? 0) + 1);
      const paid = getStoreData().orders.find((o) => o.status === 'paid' && (sold.get(o.items[0].variantSku) ?? 0) < 50)!;
      const sku = paid.items[0].variantSku;
      const variant = variants().find(({ v }) => v.sku === sku)!.v;
      await firstValueFrom(api.adjust(sku, adjustment({ mode: 'add', quantity: 4, reason: 'returned', note: 'Back from a customer' })));
      await firstValueFrom(orders.cancel(paid.id, { reason: '', restock: true }));
      const h = await firstValueFrom(api.history(sku));
      expect(h.total).toBe(h.movements.length);
      const sum = h.movements.reduce((n, m) => n + m.delta, 0);
      expect(variant.initialStock + sum).toBe(h.item.available);
      expect(h.item.available).toBeGreaterThan(variant.stock);
    });

    it('records a correction with reason, note and the user', async () => {
      const { v } = healthy();
      await firstValueFrom(api.adjust(v.sku, adjustment({ mode: 'remove', quantity: 2, reason: 'damaged', note: ' Dropped ' })));
      const m = (await firstValueFrom(api.history(v.sku))).movements[0];
      expect(m).toEqual(expect.objectContaining({ kind: 'adjustment', delta: -2, reason: 'damaged', note: 'Dropped', user: 'Alex Morgan' }));
    });

    it('records the restock of a refund and of a cancellation', async () => {
      const orders = TestBed.inject(MockOrdersApi);
      const fulfilled = getStoreData().orders.find((o) => o.status === 'fulfilled')!;
      const paid = getStoreData().orders.find((o) => o.status === 'paid' && o.id !== fulfilled.id)!;
      await firstValueFrom(orders.refund(fulfilled.id, { amount: fulfilled.total, reason: '', restock: true }));
      await firstValueFrom(orders.cancel(paid.id, { reason: 'Customer asked', restock: true }));

      const refunded = await firstValueFrom(api.history(fulfilled.items[0].variantSku));
      expect(refunded.movements).toContainEqual(
        expect.objectContaining({ kind: 'refund', orderId: fulfilled.id, orderNumber: fulfilled.number, user: 'Alex Morgan' }),
      );
      const cancelled = await firstValueFrom(api.history(paid.items[0].variantSku));
      expect(cancelled.movements).toContainEqual(expect.objectContaining({ kind: 'cancellation', orderId: paid.id }));
      const qty = paid.items.filter((it) => it.variantSku === paid.items[0].variantSku).reduce((n, it) => n + it.quantity, 0);
      expect(cancelled.movements.find((m) => m.kind === 'cancellation')!.delta).toBe(qty);
    });

    it('does not restock (or record) a refund without restock', async () => {
      const orders = TestBed.inject(MockOrdersApi);
      const order = getStoreData().orders.find((o) => o.status === 'fulfilled')!;
      await firstValueFrom(orders.refund(order.id, { amount: order.total, reason: '', restock: false }));
      const h = await firstValueFrom(api.history(order.items[0].variantSku));
      expect(h.movements.some((m) => m.kind === 'refund')).toBe(false);
      expect(TestBed.inject(StoreState).ledgerOf(order.items[0].variantSku)).toHaveLength(0);
    });

    it('caps the list but reports the total', async () => {
      const busiest = variants()
        .map(({ v }) => ({ v, n: getStoreData().orders.filter((o) => o.items.some((it) => it.variantSku === v.sku)).length }))
        .sort((a, b) => b.n - a.n)[0];
      const h = await firstValueFrom(api.history(busiest.v.sku));
      expect(h.movements.length).toBeLessThanOrEqual(100);
      expect(h.total).toBeGreaterThanOrEqual(h.movements.length);
    });
  });

  describe('low-stock notification', () => {
    const feed = () => firstValueFrom(TestBed.inject(MockNotificationsApi).list());

    it('adds one when a correction takes a variant under the threshold', async () => {
      const { p, v } = healthy();
      const before = (await feed()).length;
      await firstValueFrom(api.adjust(v.sku, adjustment({ mode: 'set', quantity: 2, reason: 'correction' })));
      const list = await feed();
      expect(list).toHaveLength(before + 1);
      expect(list[0]).toEqual(expect.objectContaining({ kind: 'low_stock', read: false, link: expect.stringContaining(v.sku) }));
      expect(list[0].title).toContain(p.name);
      // Already below the threshold: a second correction does not add another one.
      await firstValueFrom(api.adjust(v.sku, adjustment({ mode: 'set', quantity: 0, reason: 'correction' })));
      expect(await feed()).toHaveLength(before + 1);
    });

    it('stays quiet when the correction keeps the stock above the threshold or the alerts are off', async () => {
      const { v } = healthy();
      const before = (await feed()).length;
      await firstValueFrom(api.adjust(v.sku, adjustment({ mode: 'remove', quantity: 1, reason: 'damaged' })));
      expect(await feed()).toHaveLength(before);
      storage.set('mock.notifications', { lowStockAlerts: false, lowStockThreshold: 5 });
      await firstValueFrom(api.adjust(v.sku, adjustment({ mode: 'set', quantity: 1, reason: 'correction' })));
      expect(await feed()).toHaveLength(before);
    });

    it('uses the threshold of the preferences', async () => {
      const { v } = healthy();
      storage.set('mock.notifications', { lowStockAlerts: true, lowStockThreshold: v.stock - 1 });
      const before = (await feed()).length;
      await firstValueFrom(api.adjust(v.sku, adjustment({ mode: 'remove', quantity: 1, reason: 'damaged' })));
      expect(await feed()).toHaveLength(before + 1);
    });
  });
});
