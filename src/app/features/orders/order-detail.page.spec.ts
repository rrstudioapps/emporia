import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { useInstantMocks } from '../../../testing/mock-latency';
import { signInForTest } from '../../../testing/session';
import { AccessService } from '../../core/auth/access.service';
import { UserRole } from '../../core/auth/auth.models';
import { getStoreData } from '../../core/mock/store-data';
import { OrderStatus } from '../../core/store/store.models';
import { OrdersApi } from './data-access/orders.api';
import { MockOrdersApi } from './data-access/orders.api.mock';
import { OrderDetailPage } from './order-detail.page';

describe('OrderDetailPage', () => {
  useInstantMocks();
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  const idOf = (status: OrderStatus) =>
    getStoreData().orders.find((o) => o.status === status && o.discountCode)?.id ??
    getStoreData().orders.find((o) => o.status === status)!.id;

  async function render(id: string, preview: UserRole | null = null) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        signInForTest('owner'),
        MockOrdersApi,
        { provide: OrdersApi, useExisting: MockOrdersApi },
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id })) } },
      ],
    });
    TestBed.inject(AccessService).setPreview(preview);
    const fixture = TestBed.createComponent(OrderDetailPage);
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  const buttons = (el: HTMLElement) =>
    [...el.querySelectorAll('header button')].map((b) => b.textContent?.trim());

  it('shows items, totals, customer, address and timeline', async () => {
    const { el } = await render(idOf('fulfilled'));
    expect(el.querySelector('h1')!.textContent).toMatch(/Order #\d{4}/);
    expect(el.textContent).toContain('Back to orders');
    expect(el.querySelectorAll('[aria-labelledby="items-title"] li').length).toBeGreaterThan(0);
    for (const label of ['Subtotal', 'Shipping', 'Tax', 'Total'])
      expect(el.textContent).toContain(label);
    expect(el.textContent).toContain('Total spent');
    // The customer name leads to their page.
    expect(el.querySelector<HTMLAnchorElement>('#customer-title')!.closest('section')!.querySelector('a[href^="/customers/cus_"]')).not.toBeNull();
    expect(el.querySelector('address')!.textContent).toBeTruthy();
    const timeline = el.querySelector('[aria-label="Order history"]')!.textContent!;
    expect(timeline).toContain('Order placed');
    expect(timeline).toContain('Shipped with');
    expect(timeline).toContain('tracking');
  });

  it('shows the discount code when the order has one', async () => {
    const withCode = getStoreData().orders.find((o) => o.discountCode && o.discount > 0)!;
    const { el } = await render(withCode.id);
    expect(el.textContent).toContain('Discount');
    expect(el.textContent).toContain(withCode.discountCode!);
  });

  it('offers fulfill, refund and cancel on a paid order to an owner', async () => {
    const { el } = await render(idOf('paid'));
    expect(buttons(el)).toEqual(['Fulfill', 'Refund', 'Cancel order']);
    expect(el.textContent).not.toContain('Only Owners');
  });

  it('offers only refund on a shipped order and nothing on a cancelled one', async () => {
    expect(buttons((await render(idOf('fulfilled'))).el)).toEqual(['Refund']);
    TestBed.resetTestingModule();
    expect(buttons((await render(idOf('cancelled'))).el)).toEqual([]);
  });

  it('staff cannot refund and are told who can', async () => {
    const { el } = await render(idOf('paid'), 'staff');
    expect(buttons(el)).toEqual(['Fulfill', 'Cancel order']);
    expect(el.textContent).toContain('Only Owners and Admins can refund orders.');
    expect(el.textContent).not.toContain('Only Owners, Admins and Staff');
  });

  it('viewers get no buttons and two explanatory lines', async () => {
    const { el } = await render(idOf('paid'), 'viewer');
    expect(buttons(el)).toEqual([]);
    expect(el.textContent).toContain('Only Owners, Admins and Staff can fulfill or cancel orders.');
    expect(el.textContent).toContain('Only Owners and Admins can refund orders.');
  });

  it('shows "Order not found" with a link to the list for an unknown order', async () => {
    const { el } = await render('ord_nope');
    expect(el.textContent).toContain('Order not found');
    expect(el.querySelector('a[href="/orders"].btn-secondary')).not.toBeNull();
  });

  it('opens the fulfill dialog and ships the order', async () => {
    const { fixture, el } = await render(idOf('paid'));
    el.querySelector<HTMLButtonElement>('header button')!.click();
    fixture.detectChanges();
    const dialog = el.querySelector('[role=dialog]')!;
    expect(dialog.textContent).toContain('Notify customer');
    const tracking = dialog.querySelector<HTMLInputElement>('#fulfill-tracking')!;
    tracking.value = 'TRK123456';
    tracking.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    dialog.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 30));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('[role=dialog]')).toBeNull();
    expect(el.textContent).toContain('Fulfilled');
    expect(el.textContent).toContain('TRK123456');
  });
});
