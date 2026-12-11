import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { useInstantMocks } from '../../../../testing/mock-latency';
import { signInForTest } from '../../../../testing/session';
import { UserRole } from '../../../core/auth/auth.models';
import { getStoreData, unitsSoldByProduct } from '../../../core/mock/store-data';
import { StoreState } from '../../../core/mock/store-state';
import { storage } from '../../../core/storage/local-storage';
import { MockOrdersApi } from '../../orders/data-access/orders.api.mock';
import { MockProductsApi } from './products.api.mock';
import { ProductInput, ProductQuery } from './products.models';

const query = (changes: Partial<ProductQuery> = {}): ProductQuery => ({
  tab: 'all',
  search: '',
  category: 'all',
  stock: 'all',
  sort: { field: 'name', direction: 'asc' },
  page: 1,
  pageSize: 10,
  ...changes,
});

const input = (changes: Partial<ProductInput> = {}): ProductInput => ({
  name: 'Test Tee',
  description: 'A test product',
  category: 'Apparel',
  status: 'draft',
  price: 2990,
  compareAtPrice: null,
  cost: 1000,
  sku: 'TST-001',
  options: [
    { name: 'Size', values: ['S', 'M'] },
    { name: 'Color', values: ['Red'] },
  ],
  variants: [
    { sku: 'TST-001-S-RED', options: { Size: 'S', Color: 'Red' }, price: null, stock: 4 },
    { sku: 'TST-001-M-RED', options: { Size: 'M', Color: 'Red' }, price: 3290, stock: 0 },
  ],
  ...changes,
});

describe('MockProductsApi', () => {
  useInstantMocks();
  let api: MockProductsApi;

  const setup = (role: UserRole = 'owner') => {
    TestBed.resetTestingModule();
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [MockProductsApi, MockOrdersApi, signInForTest(role)] });
    api = TestBed.inject(MockProductsApi);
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
  const list = (changes: Partial<ProductQuery> = {}) => firstValueFrom(api.list(query(changes)));
  const all = (changes: Partial<ProductQuery> = {}) => list({ pageSize: 200, ...changes });

  describe('list', () => {
    it('paginates the catalogue and counts every tab', async () => {
      const page = await list();
      const products = getStoreData().products;
      expect(page.items).toHaveLength(10);
      expect(page.total).toBe(products.length);
      expect(page.counts.all).toBe(products.length);
      expect(page.counts.active).toBe(products.filter((p) => p.status === 'active').length);
      expect(page.counts.draft + page.counts.active + page.counts.archived).toBe(page.counts.all);
      const second = await list({ page: 2 });
      expect(second.items[0].id).not.toBe(page.items[0].id);
    });

    it('filters by tab keeping the counts of the other tabs', async () => {
      const base = await list();
      const drafts = await all({ tab: 'draft' });
      expect(drafts.total).toBe(base.counts.draft);
      expect(drafts.items.every((p) => p.status === 'draft')).toBe(true);
      expect(drafts.counts).toEqual(base.counts);
    });

    it('searches by name, SKU and variant SKU, ignoring case', async () => {
      const p = getStoreData().products[2];
      expect((await all({ search: p.name.toUpperCase() })).items.map((x) => x.id)).toContain(p.id);
      expect((await all({ search: p.sku.toLowerCase() })).items.map((x) => x.id)).toContain(p.id);
      const variantSku = p.variants[p.variants.length - 1].sku;
      expect((await all({ search: variantSku })).items.map((x) => x.id)).toEqual([p.id]);
      expect((await all({ search: 'zzz-no-match' })).total).toBe(0);
    });

    it('search narrows the tab counts too', async () => {
      const page = await all({ search: 'APP-' });
      expect(page.counts.all).toBe(page.total);
      expect(page.items.every((p) => p.category === 'Apparel')).toBe(true);
    });

    it('filters by category', async () => {
      const page = await all({ category: 'Footwear' });
      expect(page.total).toBe(getStoreData().products.filter((p) => p.category === 'Footwear').length);
    });

    it('filters by stock level with exclusive buckets', async () => {
      const total = (await all()).total;
      const inStock = await all({ stock: 'in_stock' });
      const low = await all({ stock: 'low' });
      const out = await all({ stock: 'out' });
      expect(inStock.total + low.total + out.total).toBe(total);
      expect(low.total).toBeGreaterThan(0);
      expect(low.items.every((p) => p.stock > 0 && p.lowVariants + p.outVariants > 0)).toBe(true);
      expect(inStock.items.every((p) => p.lowVariants + p.outVariants === 0 && p.stock > 0)).toBe(true);
    });

    it('uses the low-stock threshold of the notification preferences', async () => {
      const before = (await all({ stock: 'low' })).total;
      expect((await list()).lowStockThreshold).toBe(5);
      storage.set('mock.notifications', { lowStockThreshold: 60 });
      const page = await all({ stock: 'low' });
      expect(page.lowStockThreshold).toBe(60);
      expect(page.total).toBeGreaterThan(before);
    });

    it('sorts by name, price, stock and sold in both directions', async () => {
      const byName = (await all()).items.map((p) => p.name);
      expect(byName).toEqual([...byName].sort((a, b) => a.localeCompare(b)));
      const priceDesc = (await all({ sort: { field: 'price', direction: 'desc' } })).items.map((p) => p.priceMin);
      expect(priceDesc).toEqual([...priceDesc].sort((a, b) => b - a));
      const stockAsc = (await all({ sort: { field: 'stock', direction: 'asc' } })).items.map((p) => p.stock);
      expect(stockAsc).toEqual([...stockAsc].sort((a, b) => a - b));
      const sold = (await all({ sort: { field: 'sold', direction: 'desc' } })).items;
      expect(sold[0].sold).toBe(Math.max(...sold.map((p) => p.sold)));
    });

    it('shows sold units from the orders and price ranges from the variants', async () => {
      const sold = unitsSoldByProduct();
      const items = (await all()).items;
      for (const item of items.slice(0, 20)) expect(item.sold).toBe(sold.get(item.id) ?? 0);
      const created = await firstValueFrom(api.create(input()));
      const row = (await all({ search: 'TST-001' })).items[0];
      expect(row.id).toBe(created.id);
      expect([row.priceMin, row.priceMax]).toEqual([2990, 3290]);
      expect(row.stock).toBe(4);
      expect(row.variantCount).toBe(2);
      expect(row.outVariants).toBe(1);
    });

    it('exports every product matching the filters', async () => {
      const rows = await firstValueFrom(api.export({ tab: 'archived', search: '', category: 'all', stock: 'all', sort: { field: 'name', direction: 'asc' } }));
      expect(rows).toHaveLength((await list()).counts.archived);
    });
  });

  describe('detail', () => {
    it('returns options, variants and stats from the orders', async () => {
      const p = getStoreData().products.find((x) => x.variants.length > 3)!;
      const d = await firstValueFrom(api.get(p.id));
      expect(d.options.length).toBeGreaterThan(0);
      expect(d.variants).toHaveLength(p.variants.length);
      expect(d.variants[0].options).toEqual(expect.objectContaining({ Size: expect.any(String) }));
      expect(d.stats.unitsSold).toBe(unitsSoldByProduct().get(p.id) ?? 0);
      expect(d.stats.recentOrders.length).toBeLessThanOrEqual(5);
      const dates = d.stats.recentOrders.map((o) => o.createdAt);
      expect(dates).toEqual([...dates].sort().reverse());
    });

    it('answers 404 for an unknown product', async () => {
      expect(await status(firstValueFrom(api.get('prd_999')))).toBe(404);
    });
  });

  describe('create, update and delete', () => {
    it('creates a product with generated variant titles, uppercase SKU and a new id', async () => {
      const d = await firstValueFrom(api.create(input({ sku: 'tst-001' })));
      expect(d.id).toBe(`prd_${getStoreData().products.length + 1}`.replace(/_(\d+)/, (_, n) => `_${n.padStart(3, '0')}`));
      expect(d.sku).toBe('TST-001');
      expect(d.variants.map((v) => v.title)).toEqual(['S / Red', 'M / Red']);
      expect(d.stats.ordersCount).toBe(0);
      expect((await list()).total).toBe(getStoreData().products.length + 1);
    });

    it('a product without options gets one default variant', async () => {
      const d = await firstValueFrom(
        api.create(input({ options: [], variants: [{ sku: 'TST-001', options: {}, price: null, stock: 9 }] })),
      );
      expect(d.variants).toMatchObject([{ title: 'Default', stock: 9 }]);
      expect(d.options).toEqual([]);
    });

    it('updates a generated product (price, options, stock) and keeps it in the list', async () => {
      const p = getStoreData().products[0];
      const d = await firstValueFrom(api.get(p.id));
      const updated = await firstValueFrom(api.update(p.id, { ...d, price: 4990, compareAtPrice: 6990 }));
      expect(updated.price).toBe(4990);
      expect(updated.createdAt).toBe(p.createdAt);
      const row = (await all({ search: p.sku })).items.find((x) => x.id === p.id)!;
      expect(row.compareAtPrice).toBe(6990);
      // The generated data never changes.
      expect(getStoreData().products[0].price).toBe(p.price);
    });

    it('a stock change from the form lands in the ledger as a correction by the current user', async () => {
      const store = TestBed.inject(StoreState);
      const p = getStoreData().products.find((x) => x.variants.length > 1)!;
      const d = await firstValueFrom(api.get(p.id));
      const [first, second] = d.variants;
      await firstValueFrom(
        api.update(p.id, { ...d, variants: d.variants.map((v) => (v.sku === first.sku ? { ...v, stock: first.stock + 7 } : v)) }),
      );
      expect(store.ledgerOf(first.sku)).toMatchObject([{ delta: 7, kind: 'adjustment', reason: 'correction' }]);
      expect(store.ledgerOf(first.sku)[0].user).toBeTruthy();
      expect(store.ledgerOf(second.sku)).toEqual([]);
      // A save without stock changes adds no movements.
      await firstValueFrom(api.update(p.id, { ...d, name: 'Renamed', variants: d.variants.map((v) => (v.sku === first.sku ? { ...v, stock: first.stock + 7 } : v)) }));
      expect(store.ledgerOf(first.sku)).toHaveLength(1);
    });

    it('saving a product keeps the incoming restock of the variants that still exist', async () => {
      const store = TestBed.inject(StoreState);
      const p = getStoreData().products.find((x) => x.variants.some((v) => v.incoming))!;
      const withIncoming = p.variants.find((v) => v.incoming)!;
      const d = await firstValueFrom(api.get(p.id));
      await firstValueFrom(api.update(p.id, { ...d, price: d.price + 100 }));
      const after = store.variant(withIncoming.sku)!.variant;
      expect(after.incoming).toEqual(withIncoming.incoming);
      expect(after.initialStock).toBe(withIncoming.initialStock);
    });

    it('deletes a product, keeps the past orders readable, and answers 404 afterwards', async () => {
      const sold = unitsSoldByProduct();
      const p = getStoreData().products.find((x) => (sold.get(x.id) ?? 0) > 0)!;
      await firstValueFrom(api.delete(p.id));
      expect(await status(firstValueFrom(api.get(p.id)))).toBe(404);
      expect(await status(firstValueFrom(api.delete(p.id)))).toBe(404);
      expect(TestBed.inject(StoreState).productForOrders(p.id)!.name).toBe(p.name);
      const orders = TestBed.inject(MockOrdersApi);
      const order = getStoreData().orders.find((o) => o.items.some((i) => i.productId === p.id))!;
      const detail = await firstValueFrom(orders.get(order.id));
      expect(detail.lines.some((l) => l.productName === p.name)).toBe(true);
    });

    it('keeps the changes after a reload', async () => {
      const d = await firstValueFrom(api.create(input()));
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [MockProductsApi, signInForTest('owner')] });
      const again = TestBed.inject(MockProductsApi);
      expect((await firstValueFrom(again.get(d.id))).name).toBe('Test Tee');
    });
  });

  describe('validation (422) and duplicates (409)', () => {
    const invalid = async (changes: Partial<ProductInput>) => ({ status: await status(firstValueFrom(api.create(input(changes)))) });

    it.each([
      ['an empty name', { name: '  ' }],
      ['a price of zero', { price: 0 }],
      ['a compare-at price not above the price', { compareAtPrice: 2990 }],
      ['a negative cost', { cost: -1 }],
      ['an unknown category', { category: 'Gadgets' }],
      ['an invalid SKU', { sku: 'bad sku!' }],
      ['three options', { options: [{ name: 'A', values: ['1'] }, { name: 'B', values: ['1'] }, { name: 'C', values: ['1'] }], variants: [] }],
      ['no variants', { variants: [] }],
      ['a negative stock', { variants: [{ sku: 'X-1', options: { Size: 'S', Color: 'Red' }, price: null, stock: -3 }] }],
      ['a variant outside the options', { variants: [{ sku: 'X-1', options: { Size: 'XL', Color: 'Red' }, price: null, stock: 1 }] }],
      ['the same combination twice', { variants: [
        { sku: 'X-1', options: { Size: 'S', Color: 'Red' }, price: null, stock: 1 },
        { sku: 'X-2', options: { Size: 'S', Color: 'Red' }, price: null, stock: 1 },
      ] }],
      ['the same SKU on two variants', { variants: [
        { sku: 'X-1', options: { Size: 'S', Color: 'Red' }, price: null, stock: 1 },
        { sku: 'x-1', options: { Size: 'M', Color: 'Red' }, price: null, stock: 1 },
      ] }],
      ['duplicate option values', { options: [{ name: 'Size', values: ['S', 's'] }], variants: [{ sku: 'X-1', options: { Size: 'S' }, price: null, stock: 1 }] }],
    ] as [string, Partial<ProductInput>][])('refuses %s with 422', async (_name, changes) => {
      expect((await invalid(changes)).status).toBe(422);
    });

    it('answers 422 with a readable message', async () => {
      expect(await message(firstValueFrom(api.create(input({ compareAtPrice: 100 }))))).toContain('compare-at price must be greater');
    });

    it('refuses an SKU used by another product, or by a variant of another product, with 409', async () => {
      const p = getStoreData().products[0];
      expect(await status(firstValueFrom(api.create(input({ sku: p.sku }))))).toBe(409);
      expect(await status(firstValueFrom(api.create(input({ sku: p.sku.toLowerCase() }))))).toBe(409);
      const clash = input({ variants: [{ sku: p.variants[0].sku, options: { Size: 'S', Color: 'Red' }, price: null, stock: 1 }, { sku: 'OK-1', options: { Size: 'M', Color: 'Red' }, price: null, stock: 1 }] });
      expect(await message(firstValueFrom(api.create(clash)))).toContain(p.name);
      expect(await status(firstValueFrom(api.create(clash)))).toBe(409);
    });

    it('lets a product keep its own SKUs when it is edited', async () => {
      const p = getStoreData().products[0];
      const d = await firstValueFrom(api.get(p.id));
      expect(await status(firstValueFrom(api.update(p.id, d)))).toBe(0);
    });

    it('refuses editing a missing product with 404', async () => {
      expect(await status(firstValueFrom(api.update('prd_999', input())))).toBe(404);
    });
  });

  describe('bulk actions', () => {
    it('changes the status of several products and skips the missing ones', async () => {
      const ids = getStoreData().products.filter((p) => p.status === 'active').slice(0, 3).map((p) => p.id);
      const result = await firstValueFrom(api.setStatusMany([...ids, 'prd_999'], 'archived'));
      expect(result.done).toEqual(ids);
      expect(result.skipped).toEqual([{ id: 'prd_999', reason: 'This product no longer exists.' }]);
      const archived = await all({ tab: 'archived' });
      for (const id of ids) expect(archived.items.map((p) => p.id)).toContain(id);
    });

    it('deletes several products at once', async () => {
      const ids = getStoreData().products.slice(0, 2).map((p) => p.id);
      const before = (await list()).total;
      const result = await firstValueFrom(api.deleteMany(ids));
      expect(result.done).toEqual(ids);
      expect((await list()).total).toBe(before - 2);
    });
  });

  describe('permissions', () => {
    it.each(['staff', 'viewer'] as UserRole[])('%s can read but every write answers 403', async (role) => {
      setup(role);
      const p = getStoreData().products[0];
      expect(await status(firstValueFrom(api.create(input())))).toBe(403);
      expect(await status(firstValueFrom(api.update(p.id, input())))).toBe(403);
      expect(await status(firstValueFrom(api.delete(p.id)))).toBe(403);
      expect(await status(firstValueFrom(api.setStatusMany([p.id], 'draft')))).toBe(403);
      expect(await status(firstValueFrom(api.deleteMany([p.id])))).toBe(403);
      expect(await status(firstValueFrom(api.get(p.id)))).toBe(0);
      expect((await list()).items.length).toBeGreaterThan(0);
    });

    it('an admin can write', async () => {
      setup('admin');
      expect(await status(firstValueFrom(api.create(input())))).toBe(0);
    });
  });

  describe('shared state with the orders', () => {
    it('a refund with restock in an order raises the stock listed in the products', async () => {
      const orders = TestBed.inject(MockOrdersApi);
      const order = getStoreData().orders.find((o) => o.status === 'fulfilled')!;
      const item = order.items[0];
      const stock = async () => (await firstValueFrom(api.get(item.productId))).variants.find((v) => v.sku === item.variantSku)!.stock;
      const before = await stock();
      await firstValueFrom(orders.refund(order.id, { amount: order.total, reason: '', restock: true }));
      expect(await stock()).toBe(before + item.quantity);
    });
  });
});
