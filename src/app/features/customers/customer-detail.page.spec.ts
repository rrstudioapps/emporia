import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { useInstantMocks } from '../../../testing/mock-latency';
import { signInForTest } from '../../../testing/session';
import { AccessService } from '../../core/auth/access.service';
import { UserRole } from '../../core/auth/auth.models';
import { StoreState } from '../../core/mock/store-state';
import { getStoreData } from '../../core/mock/store-data';
import { CustomerDetailPage } from './customer-detail.page';
import { CustomersApi } from './data-access/customers.api';
import { MockCustomersApi } from './data-access/customers.api.mock';

describe('CustomerDetailPage', () => {
  useInstantMocks();
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  const withOrders = () => {
    const store = TestBed.inject(StoreState);
    return getStoreData().customers.find((c) => store.ordersOfCustomer(c.id).length >= 3)!;
  };

  async function render(id: string | null, preview: UserRole | null = null) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        signInForTest('owner'),
        MockCustomersApi,
        { provide: CustomersApi, useExisting: MockCustomersApi },
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: id ?? '' })) } },
      ],
    });
    TestBed.inject(AccessService).setPreview(preview);
    const fixture = TestBed.createComponent(CustomerDetailPage);
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  const settle = async (fixture: { whenStable(): Promise<unknown>; detectChanges(): void }) => {
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r, 30));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const type = (el: HTMLElement, selector: string, value: string) => {
    const input = el.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };

  it('shows the header, the four figures, the orders with links, the address and the controls', async () => {
    TestBed.configureTestingModule({});
    const customer = withOrders();
    TestBed.resetTestingModule();
    const { el } = await render(customer.id);
    expect(el.querySelector('h1')!.textContent).toContain(customer.name);
    expect(el.textContent).toContain(customer.email);
    expect(el.textContent).toContain('Customer since');
    for (const label of ['Orders', 'Total spent', 'Average order', 'Last order']) expect(el.querySelector('dl')!.textContent).toContain(label);
    const orderLinks = [...el.querySelectorAll<HTMLAnchorElement>('[aria-label="Customer orders"] a')];
    expect(orderLinks.length).toBeGreaterThanOrEqual(3);
    expect(orderLinks[0].getAttribute('href')).toMatch(/^\/orders\/ord_/);
    expect(el.querySelector('address')!.textContent).toContain(customer.name);
    expect(el.textContent).toContain('Back to customers');
    expect(el.querySelector<HTMLInputElement>('input[role=switch]')!.checked).toBe(customer.marketingOptIn);
  });

  it('shows only the latest 10 orders and a link to the filtered list when there are more', async () => {
    const store = TestBed.inject(StoreState);
    const many = getStoreData().customers.find((c) => store.ordersOfCustomer(c.id).length > 10)!;
    const total = store.ordersOfCustomer(many.id).length;
    TestBed.resetTestingModule();
    const { el } = await render(many.id);
    expect(el.querySelectorAll('[aria-label="Customer orders"] li')).toHaveLength(10);
    const link = [...el.querySelectorAll<HTMLAnchorElement>('a')].find((a) => a.textContent!.includes('View all'))!;
    expect(link.textContent).toContain(`View all ${total} orders`);
    expect(link.getAttribute('href')).toBe(`/orders?customer=${many.id}`);
  });

  it('adds and deletes a note, adds and removes a tag, and toggles marketing', async () => {
    const customer = getStoreData().customers[1];
    const { fixture, el } = await render(customer.id);

    type(el, '#new-note', 'Prefers DHL');
    el.querySelector<HTMLTextAreaElement>('#new-note')!.form!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    expect(el.querySelector('[aria-label=Notes]')!.textContent).toContain('Prefers DHL');
    expect(el.querySelector('[aria-label=Notes]')!.textContent).toContain('Alex Morgan');

    type(el, '#new-tag', 'Wholesale');
    el.querySelector<HTMLInputElement>('#new-tag')!.form!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    expect(el.querySelector('[aria-label=Tags]')!.textContent).toContain('wholesale');

    const sw = el.querySelector<HTMLInputElement>('input[role=switch]')!;
    sw.checked = !customer.marketingOptIn;
    sw.dispatchEvent(new Event('change'));
    await settle(fixture);
    expect(el.querySelector<HTMLInputElement>('input[role=switch]')!.checked).toBe(!customer.marketingOptIn);

    el.querySelector<HTMLButtonElement>('[aria-label="Remove tag wholesale"]')!.click();
    await settle(fixture);
    expect(el.querySelector('[aria-label=Tags]')).toBeNull();
    el.querySelector<HTMLButtonElement>('[aria-label="Delete note"]')!.click();
    await settle(fixture);
    expect(el.textContent).toContain('No notes yet.');
  });

  it('shows a validation message instead of sending an empty note or a bad tag', async () => {
    const { fixture, el } = await render(getStoreData().customers[1].id);
    el.querySelector<HTMLTextAreaElement>('#new-note')!.form!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    expect(el.textContent).toContain('Write the note first.');
    type(el, '#new-tag', 'No Spaces!');
    el.querySelector<HTMLInputElement>('#new-tag')!.form!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    expect(el.textContent).toContain('Use lowercase letters, numbers and dashes in a tag.');
  });

  it('opens the edit dialog for people who can write', async () => {
    const { fixture, el } = await render(getStoreData().customers[1].id);
    [...el.querySelectorAll('header button')].find((b) => b.textContent?.includes('Edit customer'))!.dispatchEvent(new Event('click'));
    await settle(fixture);
    expect(el.querySelector('[role=dialog]')!.getAttribute('aria-label')).toBe('Edit customer');
    expect(el.querySelector<HTMLInputElement>('#customer-name')!.value).toBe(getStoreData().customers[1].name);
  });

  it('viewers see everything but cannot change anything', async () => {
    const { el } = await render(getStoreData().customers[1].id, 'viewer');
    expect(el.textContent).toContain('Only Owners, Admins and Staff can edit customers.');
    expect(el.querySelector('#new-note')).toBeNull();
    expect(el.querySelector('#new-tag')).toBeNull();
    expect(el.querySelector('header button')).toBeNull();
    expect(el.querySelector<HTMLInputElement>('input[role=switch]')!.disabled).toBe(true);
  });

  it('says when the customer does not exist', async () => {
    const { el } = await render('cus_nope');
    expect(el.textContent).toContain('Customer not found');
  });
});
