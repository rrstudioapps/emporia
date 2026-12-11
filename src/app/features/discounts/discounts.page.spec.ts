import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { useInstantMocks } from '../../../testing/mock-latency';
import { signInForTest } from '../../../testing/session';
import { AccessService } from '../../core/auth/access.service';
import { UserRole } from '../../core/auth/auth.models';
import { getStoreData } from '../../core/mock/store-data';
import { DiscountsApi } from './data-access/discounts.api';
import { MockDiscountsApi } from './data-access/discounts.api.mock';
import { DiscountsPage } from './discounts.page';

describe('DiscountsPage', () => {
  useInstantMocks();
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  async function render(preview: UserRole | null = null) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        signInForTest('owner'),
        MockDiscountsApi,
        { provide: DiscountsApi, useExisting: MockDiscountsApi },
      ],
    });
    TestBed.inject(AccessService).setPreview(preview);
    const fixture = TestBed.createComponent(DiscountsPage);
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

  it('lists the codes with value, conditions, usage, period, status, revenue and discount given, and counts on the tabs', async () => {
    const { el } = await render();
    expect(rows(el)).toHaveLength(getStoreData().discounts.length);
    for (const name of ['All', 'Active', 'Scheduled', 'Expired', 'Disabled']) expect(tab(el, name).textContent).toMatch(/\d+/);
    for (const label of ['Code', 'Discount', 'Conditions', 'Usage', 'Period', 'Status', 'Revenue'])
      expect(el.querySelector('thead')!.textContent).toContain(label);
    const text = el.querySelector('tbody')!.textContent!;
    expect(text).toContain('WELCOME10');
    expect(text).toContain('10% off');
    expect(text).toContain('Free shipping');
    expect(text).toMatch(/\d+ \/ \d+/);
    expect(el.querySelector('tbody [role=progressbar]')).not.toBeNull();
    expect(el.querySelector('[aria-label="Copy code WELCOME10"]')).not.toBeNull();
    expect(el.querySelector('tbody a')!.getAttribute('href')).toMatch(/^\/discounts\//);
  });

  it('filters by status tab', async () => {
    const { fixture, el } = await render();
    tab(el, 'Disabled').click();
    await settle(fixture);
    const count = Number(tab(el, 'Disabled').textContent!.replace(/\D/g, ''));
    expect(rows(el)).toHaveLength(count);
    expect(el.querySelector('tbody')!.textContent).toContain('OLDWELCOME5');
    expect(tab(el, 'Disabled').getAttribute('aria-selected')).toBe('true');
  });

  it('searches by code and shows the empty state', async () => {
    const { fixture, el } = await render();
    const input = el.querySelector<HTMLInputElement>('input[type=search]')!;
    input.value = 'black';
    input.dispatchEvent(new Event('input'));
    await new Promise((r) => setTimeout(r, 350));
    await settle(fixture);
    expect(rows(el).length).toBeGreaterThanOrEqual(2);
    input.value = 'zzzz-nothing';
    input.dispatchEvent(new Event('input'));
    await new Promise((r) => setTimeout(r, 350));
    await settle(fixture);
    expect(el.textContent).toContain('No discount codes match these filters');
  });

  it('owners can select codes and get Disable, Enable and Delete', async () => {
    const { fixture, el } = await render();
    expect(el.textContent).not.toContain('Only Owners and Admins can manage discounts.');
    expect(el.textContent).toContain('New discount');
    el.querySelectorAll<HTMLInputElement>('tbody input[type=checkbox]')[0].click();
    await settle(fixture);
    const bulk = el.querySelector('[aria-label="Bulk actions"]')!;
    for (const label of ['Disable', 'Enable', 'Delete']) expect(bulk.textContent).toContain(label);
  });

  it('staff and viewers get a read-only list with a line saying who can manage', async () => {
    for (const role of ['staff', 'viewer'] as const) {
      TestBed.resetTestingModule();
      const { fixture, el } = await render(role);
      await settle(fixture);
      expect(el.textContent).toContain('Only Owners and Admins can manage discounts.');
      expect(el.querySelectorAll('input[type=checkbox]')).toHaveLength(0);
      expect(el.textContent).not.toContain('New discount');
      expect(rows(el).length).toBeGreaterThan(5);
    }
  });
});
