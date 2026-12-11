import { TestBed } from '@angular/core/testing';
import { MockOrdersApi } from '../../features/orders/data-access/orders.api.mock';
import { firstValueFrom } from 'rxjs';
import { useInstantMocks } from '../../../testing/mock-latency';
import { signInForTest } from '../../../testing/session';
import { Order, Product } from '../store/store.models';
import { getStoreData, isRevenueOrder, refundedOf } from './store-data';
import { StoreState } from './store-state';

describe('StoreState', () => {
  useInstantMocks();
  let state: StoreState;

  const setup = () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [signInForTest('owner')] });
    state = TestBed.inject(StoreState);
  };
  beforeEach(() => {
    localStorage.clear();
    setup();
  });
  afterEach(() => localStorage.clear());

  /** A paid order with at least one line of a product that still exists. */
  const paidOrder = (): Order => state.current().orders.find((o) => o.status === 'paid')!;
  const stockOf = (order: Order) => state.product(order.items[0].productId)!.variants.find((v) => v.sku === order.items[0].variantSku)!.stock;
  const revenue = () => state.monthlyRevenue().reduce((sum, m) => sum + m.revenue, 0);

  it('starts equal to the generated data and never mutates it', () => {
    const generated = getStoreData();
    expect(state.current().orders).toBe(generated.orders);
    const order = paidOrder();
    state.applyOrderChange(order.id, {
      status: 'cancelled',
      paymentStatus: 'refunded',
      refunded: order.total,
      event: { type: 'cancelled', message: 'x' },
      restock: 'all',
    });
    expect(generated.orders.find((o) => o.id === order.id)!.status).toBe('paid');
    expect(state.order(order.id)!.status).toBe('cancelled');
  });

  it('a full refund with restock puts the units back in stock', () => {
    const order = paidOrder();
    const before = stockOf(order);
    state.applyOrderChange(order.id, {
      status: 'refunded',
      paymentStatus: 'refunded',
      refunded: order.total,
      event: { type: 'refunded', message: 'x', restocked: true },
      restock: 'refunded',
    });
    expect(stockOf(order)).toBe(before + order.items[0].quantity);
  });

  it('a refund without restock leaves the stock alone', () => {
    const order = paidOrder();
    const before = stockOf(order);
    state.applyOrderChange(order.id, {
      status: 'refunded',
      paymentStatus: 'refunded',
      refunded: order.total,
      event: { type: 'refunded', message: 'x', restocked: false },
      restock: false,
    });
    expect(stockOf(order)).toBe(before);
  });

  it('partial refunds restock in proportion and never twice for the same units', () => {
    const order = state.current().orders.find((o) => o.status === 'paid' && o.items.some((i) => i.quantity >= 2))!;
    const item = order.items.find((i) => i.quantity >= 2)!;
    const stock = () => state.product(item.productId)!.variants.find((v) => v.sku === item.variantSku)!.stock;
    const before = stock();
    const refund = (refunded: number) =>
      state.applyOrderChange(order.id, {
        status: refunded >= order.total ? 'refunded' : 'paid',
        paymentStatus: refunded >= order.total ? 'refunded' : 'paid',
        refunded,
        event: { type: 'refunded', message: 'x', restocked: true },
        restock: 'refunded',
      });
    refund(1);
    expect(stock()).toBe(before);
    refund(order.total);
    expect(stock()).toBe(before + item.quantity);
    // Another pass does not restock the same units again.
    refund(order.total);
    expect(stock()).toBe(before + item.quantity);
  });

  it('a cancellation takes the order out of the revenue', () => {
    const order = paidOrder();
    const before = revenue();
    state.applyOrderChange(order.id, {
      status: 'cancelled',
      paymentStatus: 'refunded',
      refunded: order.total,
      event: { type: 'cancelled', message: 'x' },
      restock: false,
    });
    expect(revenue()).toBe(before - order.total);
    expect(state.current().orders.filter(isRevenueOrder)).not.toContain(state.order(order.id));
  });

  it('a partial refund lowers revenue, units sold stay and customer spend follows', () => {
    const order = paidOrder();
    const spendBefore = state.customerSpend().get(order.customerId)!.totalSpent;
    const before = revenue();
    state.applyOrderChange(order.id, {
      status: 'paid',
      paymentStatus: 'paid',
      refunded: 500,
      event: { type: 'refunded', message: 'x' },
      restock: false,
    });
    expect(revenue()).toBe(before - 500);
    expect(state.customerSpend().get(order.customerId)!.totalSpent).toBe(spendBefore - 500);
    expect(refundedOf(state.order(order.id)!)).toBe(500);
  });

  it('units sold and low stock read the current state', () => {
    const order = paidOrder();
    const soldBefore = state.unitsSold().get(order.items[0].productId) ?? 0;
    state.applyOrderChange(order.id, {
      status: 'cancelled',
      paymentStatus: 'refunded',
      refunded: order.total,
      event: { type: 'cancelled', message: 'x' },
      restock: 'all',
    });
    const soldAfter = state.unitsSold().get(order.items[0].productId) ?? 0;
    expect(soldAfter).toBe(soldBefore - order.items.filter((i) => i.productId === order.items[0].productId).reduce((s, i) => s + i.quantity, 0));
    const low = state.lowStock(5)[0];
    const product = state.product(low.product.id)!;
    state.saveProduct({ ...product, variants: product.variants.map((v) => ({ ...v, stock: 999 })) });
    expect(state.lowStock(5).some((l) => l.product.id === product.id)).toBe(false);
  });

  it('creates, edits and deletes products in the same state, keeping past orders readable', () => {
    const id = state.newProductId();
    const created: Product = { ...getStoreData().products[0], id, name: 'New thing', sku: 'NEW-1', variants: [] };
    state.saveProduct(created);
    expect(state.current().products.at(-1)!.id).toBe(id);
    state.saveProduct({ ...created, name: 'Renamed' });
    expect(state.product(id)!.name).toBe('Renamed');

    const old = getStoreData().products[0];
    state.removeProducts([old.id, id]);
    expect(state.product(old.id)).toBeUndefined();
    expect(state.product(id)).toBeUndefined();
    expect(state.productForOrders(old.id)!.name).toBe(old.name);
    expect(state.current().products).toHaveLength(getStoreData().products.length - 1);
    // A deleted id is not reused.
    expect(state.newProductId()).not.toBe(id);
  });

  it('persists across a reload', () => {
    const order = paidOrder();
    state.applyOrderChange(order.id, {
      status: 'fulfilled',
      paymentStatus: 'paid',
      refunded: 0,
      event: { type: 'fulfilled', message: 'Shipped' },
      restock: false,
    });
    state.removeProducts([getStoreData().products[3].id]);
    setup();
    expect(state.order(order.id)!.status).toBe('fulfilled');
    expect(state.orderEvents(order.id)).toHaveLength(1);
    expect(state.product(getStoreData().products[3].id)).toBeUndefined();
  });

  it('reset goes back to the generated data', () => {
    state.removeProducts([getStoreData().products[0].id]);
    state.reset();
    expect(state.current().products).toHaveLength(getStoreData().products.length);
  });

  describe('old emporia.mock.orders key', () => {
    it('is converted into the new state and removed', () => {
      const order = paidOrder();
      localStorage.setItem(
        'emporia.mock.orders',
        JSON.stringify({ [order.id]: { status: 'fulfilled', paymentStatus: 'paid', refunded: 0, events: [{ id: 'e1', type: 'fulfilled', at: '2026-01-01T00:00:00Z', message: 'Shipped with DHL' }] } }),
      );
      setup();
      expect(state.order(order.id)!.status).toBe('fulfilled');
      expect(state.orderEvents(order.id)).toHaveLength(1);
      expect(localStorage.getItem('emporia.mock.orders')).toBeNull();
    });

    it('ignores garbage without crashing', () => {
      localStorage.setItem('emporia.mock.orders', '"not an object"');
      setup();
      expect(state.current().orders).toBe(getStoreData().orders);
      localStorage.setItem('emporia.mock.orders', JSON.stringify({ x: 3, y: { status: 5 } }));
      setup();
      expect(state.current().orders).toBe(getStoreData().orders);
      localStorage.setItem('emporia.mock.store', '{bad json');
      setup();
      expect(state.current().orders).toBe(getStoreData().orders);
    });
  });

  describe('stock ledger', () => {
    it('adjustStock changes the variant and records who, why and by how much', () => {
      const { product, variant } = state.variant(getStoreData().products[0].variants[0].sku)!;
      const entry = state.adjustStock(variant.sku, variant.stock + 6, { reason: 'received', note: 'PO', user: 'Alex' })!;
      expect(entry).toEqual(expect.objectContaining({ delta: 6, kind: 'adjustment', reason: 'received', note: 'PO', user: 'Alex', productId: product.id }));
      expect(state.variant(variant.sku)!.variant.stock).toBe(variant.stock + 6);
      expect(state.ledgerOf(variant.sku)).toEqual([entry]);
      expect(state.adjustStock('NOPE', 1, { reason: 'other', note: '', user: null })).toBeUndefined();
    });

    it('keeps the ledger across a reload and reads a state saved before it existed', () => {
      const sku = getStoreData().products[0].variants[0].sku;
      state.adjustStock(sku, 99, { reason: 'correction', note: '', user: null });
      setup();
      expect(state.ledgerOf(sku)).toHaveLength(1);
      expect(state.variant(sku)!.variant.stock).toBe(99);

      localStorage.setItem('emporia.mock.store', JSON.stringify({ v: 1, orders: {}, products: {}, deleted: [] }));
      setup();
      expect(state.ledgerOf(sku)).toEqual([]);
      state.adjustStock(sku, 1, { reason: 'correction', note: '', user: null });
      expect(state.ledgerOf(sku)).toHaveLength(1);
    });

    it('a restock from an order lands in the ledger with the order and the user', () => {
      const order = paidOrder();
      state.applyOrderChange(order.id, {
        status: 'cancelled',
        paymentStatus: 'refunded',
        refunded: order.total,
        event: { type: 'cancelled', message: 'x' },
        restock: 'all',
        user: 'Alex',
      });
      const entry = state.ledgerOf(order.items[0].variantSku)[0];
      expect(entry).toEqual(expect.objectContaining({ kind: 'cancellation', orderId: order.id, user: 'Alex' }));
    });
  });

  describe('discounts', () => {
    const copy = () => ({ ...state.discount('WELCOME10')!, code: 'NEW10', usageCount: 99 });

    it('starts with the generated codes and counts their uses from the orders', () => {
      expect(state.current().discounts).toHaveLength(getStoreData().discounts.length);
      for (const d of state.current().discounts)
        expect(d.usageCount).toBe(state.current().orders.filter((o) => o.discountCode === d.code).length);
      expect(state.discount('welcome10')?.code).toBe('WELCOME10');
      expect(state.discount('OLDWELCOME5')?.disabled).toBe(true);
    });

    it('saves, changes and removes codes without touching the generated data, and survives a reload', () => {
      state.saveDiscount(copy());
      expect(state.discount('NEW10')!.usageCount).toBe(0);
      state.saveDiscount({ ...state.discount('FREESHIP')!, disabled: true });
      state.removeDiscounts(['WELCOME10']);
      expect(getStoreData().discounts.find((d) => d.code === 'WELCOME10')).toBeDefined();
      setup();
      expect(state.discount('NEW10')).toBeDefined();
      expect(state.discount('FREESHIP')!.disabled).toBe(true);
      expect(state.discount('WELCOME10')).toBeUndefined();
      expect(state.current().discounts.some((d) => d.code === 'WELCOME10')).toBe(false);
      state.saveDiscount({ ...copy(), code: 'WELCOME10' });
      expect(state.discount('WELCOME10')).toBeDefined();
    });

    it('reads a saved state from before discounts existed', () => {
      localStorage.setItem('emporia.mock.store', JSON.stringify({ v: 1, orders: {}, products: {}, deleted: [] }));
      setup();
      expect(state.current().discounts).toHaveLength(getStoreData().discounts.length);
    });
  });

  describe('shared by the mocks', () => {
    it('a refund with restock through the orders mock raises the stock seen by the state', async () => {
      TestBed.resetTestingModule();
      localStorage.clear();
      TestBed.configureTestingModule({ providers: [MockOrdersApi, signInForTest('owner')] });
      const api = TestBed.inject(MockOrdersApi);
      const shared = TestBed.inject(StoreState);
      const order = shared.current().orders.find((o) => o.status === 'fulfilled')!;
      const before = shared.product(order.items[0].productId)!.variants.find((v) => v.sku === order.items[0].variantSku)!.stock;
      await firstValueFrom(api.refund(order.id, { amount: order.total, reason: '', restock: true }));
      const after = shared.product(order.items[0].productId)!.variants.find((v) => v.sku === order.items[0].variantSku)!.stock;
      expect(after).toBe(before + order.items[0].quantity);
    });
  });
});
