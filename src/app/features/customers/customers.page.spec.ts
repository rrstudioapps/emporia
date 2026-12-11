import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { useInstantMocks } from '../../../testing/mock-latency';
import { signInForTest } from '../../../testing/session';
import { AccessService } from '../../core/auth/access.service';
import { UserRole } from '../../core/auth/auth.models';
import { getStoreData } from '../../core/mock/store-data';
import { CustomersPage } from './customers.page';
import { CustomersApi } from './data-access/customers.api';
import { MockCustomersApi } from './data-access/customers.api.mock';

describe('CustomersPage', () => {
  useInstantMocks();
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  async function render(preview: UserRole | null = null) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        signInForTest('owner'),
        MockCustomersApi,
        { provide: CustomersApi, useExisting: MockCustomersApi },
      ],
    });
    TestBed.inject(AccessService).setPreview(preview);
    const fixture = TestBed.createComponent(CustomersPage);
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  const rows = (el: HTMLElement) => [...el.querySelectorAll<HTMLTableRowElement>('tbody tr')];
  const tab = (el: HTMLElement, name: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('[role=tab]')].find((t) => t.textContent?.trim().startsWith(name))!;
  const settle = async (fixture: { whenStable(): Promise<unknown>; detectChanges(): void }) => {
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 30));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  it('lists customers with name, email, country, orders, total spent, last order and marketing, with segment counts on the tabs', async () => {
    const { el } = await render();
    expect(rows(el)).toHaveLength(10);
    const total = getStoreData().customers.length.toLocaleString('en-US');
    expect(tab(el, 'All').textContent).toContain(total);
    for (const name of ['New', 'Returning', 'VIP', 'At risk', 'Subscribed']) expect(tab(el, name).textContent).toMatch(/\d+/);
    for (const label of ['Customer', 'Country', 'Orders', 'Total spent', 'Last order', 'Marketing'])
      expect(el.querySelector('thead')!.textContent).toContain(label);
    const first = rows(el)[0];
    expect(first.textContent).toContain('@');
    expect(first.textContent).toMatch(/€|\d,\d{3}\.\d\d|\d\.\d\d/);
    expect(first.textContent).toMatch(/Subscribed|Not subscribed/);
    expect(first.querySelector('a')!.getAttribute('href')).toMatch(/^\/customers\/cus_/);
  });

  it('filters by segment and explains the VIP rule', async () => {
    const { fixture, el } = await render();
    tab(el, 'VIP').click();
    await settle(fixture);
    const count = Number(tab(el, 'VIP').textContent!.replace(/\D/g, ''));
    expect(rows(el).length).toBe(Math.min(count, 10));
    expect(el.textContent).toContain('top 5%');
    expect(tab(el, 'VIP').getAttribute('aria-selected')).toBe('true');
  });

  it('searches by name, narrowing the list, and shows the empty state', async () => {
    const { fixture, el } = await render();
    const input = el.querySelector<HTMLInputElement>('input[type=search]')!;
    input.value = getStoreData().customers[2].email;
    input.dispatchEvent(new Event('input'));
    await new Promise((r) => setTimeout(r, 350));
    await settle(fixture);
    expect(rows(el)).toHaveLength(1);
    input.value = 'zzzz-nobody';
    input.dispatchEvent(new Event('input'));
    await new Promise((r) => setTimeout(r, 350));
    await settle(fixture);
    expect(el.textContent).toContain('No customers match these filters');
  });

  it('owners can select customers and get the Add tag action', async () => {
    const { fixture, el } = await render();
    expect(el.textContent).not.toContain('Only Owners, Admins and Staff can edit customers.');
    el.querySelectorAll<HTMLInputElement>('tbody input[type=checkbox]')[0].click();
    await settle(fixture);
    const bulk = el.querySelector('[aria-label="Bulk actions"]')!;
    expect(bulk.textContent).toContain('1');
    expect(bulk.textContent).toContain('Add tag');
  });

  it('viewers get a read-only list: no checkboxes, a line saying who can edit', async () => {
    const { fixture, el } = await render('viewer');
    await settle(fixture);
    expect(el.textContent).toContain('Only Owners, Admins and Staff can edit customers.');
    expect(el.querySelectorAll('input[type=checkbox]')).toHaveLength(0);
    expect(rows(el)).toHaveLength(10);
  });
});
