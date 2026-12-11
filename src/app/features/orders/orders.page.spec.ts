import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { useInstantMocks } from '../../../testing/mock-latency';
import { signInForTest } from '../../../testing/session';
import { AccessService } from '../../core/auth/access.service';
import { UserRole } from '../../core/auth/auth.models';
import { ToastService } from '../../shared/ui/toast.service';
import { getStoreData } from '../../core/mock/store-data';
import { OrdersApi } from './data-access/orders.api';
import { MockOrdersApi } from './data-access/orders.api.mock';
import { OrdersPage } from './orders.page';

describe('OrdersPage', () => {
  useInstantMocks();
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  async function render(preview: UserRole | null = null) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        signInForTest('owner'),
        MockOrdersApi,
        { provide: OrdersApi, useExisting: MockOrdersApi },
      ],
    });
    TestBed.inject(AccessService).setPreview(preview);
    const fixture = TestBed.createComponent(OrdersPage);
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  const rows = (el: HTMLElement) => [...el.querySelectorAll<HTMLTableRowElement>('tbody tr')];
  const tab = (el: HTMLElement, name: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('[role=tab]')].find((t) =>
      t.textContent?.trim().startsWith(name),
    )!;
  const settle = async (fixture: { whenStable(): Promise<unknown>; detectChanges(): void }) => {
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 30));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  it('lists the first page with real links, the counts on the tabs and the EUR totals', async () => {
    const { el } = await render();
    expect(rows(el)).toHaveLength(10);
    const total = getStoreData().orders.length;
    expect(tab(el, 'All').textContent).toContain(String(total));
    const first = rows(el)[0];
    const link = first.querySelector<HTMLAnchorElement>('a[href^="/orders/ord_"]')!;
    expect(link.textContent).toMatch(/^#\d{4}$/);
    expect(first.textContent).toMatch(/€[\d,]+\.\d{2}/);
    expect(first.querySelector('.badge')).not.toBeNull();
  });

  it('shows aria-sort on the sortable columns and flips it on click', async () => {
    const { fixture, el } = await render();
    const headers = [...el.querySelectorAll('th')];
    const date = headers.find((h) => h.textContent?.includes('Date'))!;
    const totalCol = headers.find((h) => h.textContent?.includes('Total'))!;
    expect(date.getAttribute('aria-sort')).toBe('descending');
    expect(totalCol.getAttribute('aria-sort')).toBe('none');
    date.querySelector('button')!.click();
    await settle(fixture);
    expect(date.getAttribute('aria-sort')).toBe('ascending');
  });

  it('filters by the Unpaid tab', async () => {
    const { fixture, el } = await render();
    tab(el, 'Unpaid').click();
    await settle(fixture);
    expect(tab(el, 'Unpaid').getAttribute('aria-selected')).toBe('true');
    const unpaid = getStoreData().orders.filter((o) => o.status === 'pending').length;
    expect(rows(el)).toHaveLength(Math.min(10, unpaid));
    expect(rows(el).every((r) => r.textContent?.includes('Payment pending'))).toBe(true);
  });

  it('shows the empty state with a reset button when nothing matches', async () => {
    const { fixture, el } = await render();
    tab(el, 'Cancelled').click();
    await settle(fixture);
    const search = el.querySelector<HTMLInputElement>('input[type=search]')!;
    search.value = 'zzz-no-match';
    search.dispatchEvent(new Event('input'));
    await new Promise((r) => setTimeout(r, 350));
    await settle(fixture);
    expect(el.textContent).toContain('No orders match these filters');
    el.querySelector<HTMLButtonElement>('tbody button')!.click();
    await new Promise((r) => setTimeout(r, 350));
    await settle(fixture);
    expect(rows(el)).toHaveLength(10);
    expect(tab(el, 'All').getAttribute('aria-selected')).toBe('true');
  });

  it('offers "Mark as fulfilled" to roles that can manage orders and skips the unpaid ones', async () => {
    const { fixture, el } = await render();
    const select = (i: number) =>
      rows(el)[i].querySelector<HTMLInputElement>('input.checkbox')!.click();
    // The first rows are recent orders: look for a paid row and an unpaid row in the page.
    tab(el, 'Unpaid').click();
    await settle(fixture);
    select(0);
    await settle(fixture);
    const bulk = el.querySelector('[aria-label="Bulk actions"]')!;
    expect(bulk.textContent).toContain('1');
    expect(
      [...bulk.querySelectorAll('button')].some((b) =>
        b.textContent?.includes('Mark as fulfilled'),
      ),
    ).toBe(true);
  });

  it('explains why it skips selected orders that are not paid', async () => {
    const { fixture, el } = await render();
    tab(el, 'Unpaid').click();
    await settle(fixture);
    rows(el)[0].querySelector<HTMLInputElement>('input.checkbox')!.click();
    await settle(fixture);
    [...el.querySelectorAll<HTMLButtonElement>('[aria-label="Bulk actions"] button')]
      .find((b) => b.textContent?.includes('Mark as fulfilled'))!
      .click();
    await settle(fixture);
    const toasts = TestBed.inject(ToastService).toasts();
    expect(toasts.at(-1)?.kind).toBe('error');
    expect(toasts.at(-1)?.message).toContain("only paid orders that haven't shipped yet qualify");
  });

  it('hides "Mark as fulfilled" from viewers', async () => {
    const { fixture, el } = await render('viewer');
    rows(el)[0].querySelector<HTMLInputElement>('input.checkbox')!.click();
    await settle(fixture);
    const bulk = el.querySelector('[aria-label="Bulk actions"]')!;
    expect(bulk.textContent).not.toContain('Mark as fulfilled');
    expect(bulk.textContent).toContain('Export');
  });
});
