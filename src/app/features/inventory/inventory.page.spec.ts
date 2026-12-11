import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { useInstantMocks } from '../../../testing/mock-latency';
import { signInForTest } from '../../../testing/session';
import { AccessService } from '../../core/auth/access.service';
import { UserRole } from '../../core/auth/auth.models';
import { getStoreData } from '../../core/mock/store-data';
import { ToastService } from '../../shared/ui/toast.service';
import { InventoryApi } from './data-access/inventory.api';
import { MockInventoryApi } from './data-access/inventory.api.mock';
import { InventoryPage } from './inventory.page';

describe('InventoryPage', () => {
  useInstantMocks();
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  async function render(preview: UserRole | null = null) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        signInForTest('owner'),
        MockInventoryApi,
        { provide: InventoryApi, useExisting: MockInventoryApi },
      ],
    });
    TestBed.inject(AccessService).setPreview(preview);
    const fixture = TestBed.createComponent(InventoryPage);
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
  const variantCount = getStoreData().products.reduce((n, p) => n + p.variants.length, 0);
  const stockInput = (row: HTMLElement) => row.querySelector<HTMLInputElement>('input[aria-label^="Available stock"]')!;
  const type = (input: HTMLInputElement, value: string) => {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };

  it('lists one row per variant with SKU, status and the counts on the tabs', async () => {
    const { el } = await render();
    expect(rows(el)).toHaveLength(10);
    expect(tab(el, 'All').textContent).toContain(variantCount.toLocaleString('en-US'));
    expect(tab(el, 'Low stock').textContent).toMatch(/\d+/);
    expect(rows(el)[0].textContent).toMatch(/[A-Z]{3}-\d{3}/);
    expect(rows(el)[0].querySelector('.badge')).not.toBeNull();
    expect(el.querySelector('table')!.textContent).toContain('Committed');
  });

  it('filters by the Out of stock tab', async () => {
    const { fixture, el } = await render();
    tab(el, 'Out of stock').click();
    await settle(fixture);
    expect(tab(el, 'Out of stock').getAttribute('aria-selected')).toBe('true');
    expect(rows(el).length).toBeGreaterThan(0);
    expect(rows(el).every((r) => r.querySelector('.badge')?.textContent?.includes('Out of stock'))).toBe(true);
  });

  it('shows aria-sort on the sortable columns and flips it on click', async () => {
    const { fixture, el } = await render();
    const headers = [...el.querySelectorAll('th')];
    const product = headers.find((h) => h.textContent?.includes('Product'))!;
    const available = headers.find((h) => h.textContent?.includes('Available'))!;
    expect(product.getAttribute('aria-sort')).toBe('ascending');
    available.querySelector('button')!.click();
    await settle(fixture);
    expect(available.getAttribute('aria-sort')).toBe('descending');
    expect(product.getAttribute('aria-sort')).toBe('none');
  });

  it('shows the empty state with a reset button when nothing matches', async () => {
    const { fixture, el } = await render();
    const search = el.querySelector<HTMLInputElement>('input[type=search]')!;
    search.value = 'zzz-no-match';
    search.dispatchEvent(new Event('input'));
    await new Promise((r) => setTimeout(r, 350));
    await settle(fixture);
    expect(el.textContent).toContain('No variants match these filters');
    el.querySelector<HTMLButtonElement>('tbody button')!.click();
    await new Promise((r) => setTimeout(r, 350));
    await settle(fixture);
    expect(rows(el)).toHaveLength(10);
  });

  it('saves a quick edit inline and only offers Save once the value changed', async () => {
    const { fixture, el } = await render();
    const row = rows(el)[0];
    const sku = row.querySelector<HTMLInputElement>('input[aria-label^="Available stock"]')!.getAttribute('aria-label')!.replace('Available stock for ', '');
    expect(row.querySelector(`[aria-label="Save stock for ${sku}"]`)).toBeNull();
    type(stockInput(row), '77');
    await settle(fixture);
    row.querySelector<HTMLButtonElement>(`[aria-label="Save stock for ${sku}"]`)!.click();
    await settle(fixture);
    expect(TestBed.inject(ToastService).toasts().at(-1)?.message).toContain(`${sku} `);
    expect(TestBed.inject(ToastService).toasts().at(-1)?.message).toContain('→ 77');
    const updated = rows(el).find((r) => stockInput(r).getAttribute('aria-label') === `Available stock for ${sku}`);
    expect(updated ? stockInput(updated).value : '77').toBe('77');
  });

  it('refuses a non-numeric inline value with a message', async () => {
    const { fixture, el } = await render();
    const row = rows(el)[0];
    type(stockInput(row), 'abc');
    await settle(fixture);
    row.querySelector<HTMLButtonElement>('[aria-label^="Save stock for"]')!.click();
    await settle(fixture);
    expect(TestBed.inject(ToastService).toasts().at(-1)?.message).toBe('Enter a whole number of units.');
  });

  it('opens the adjust dialog with a live preview and saves', async () => {
    const { fixture, el } = await render();
    rows(el)[0].querySelector<HTMLButtonElement>('[aria-label^="Adjust stock of"]')!.click();
    await settle(fixture);
    const dialog = el.querySelector('[role=dialog]')!;
    const current = Number(dialog.querySelector('[data-testid=adjust-preview] b')!.textContent);
    const quantity = dialog.querySelector<HTMLInputElement>('#adjust-quantity')!;
    type(quantity, '8');
    await settle(fixture);
    expect(dialog.querySelector('[data-testid=adjust-preview]')!.textContent).toContain(`${current}`);
    expect(dialog.querySelector('[data-testid=adjust-preview]')!.textContent).toContain(`${current + 8}`);
    [...dialog.querySelectorAll<HTMLButtonElement>('[role=radio]')].find((b) => b.textContent?.includes('Set to'))!.click();
    await settle(fixture);
    expect(dialog.querySelector('[data-testid=adjust-preview]')!.textContent).toContain('8');
    dialog.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await settle(fixture);
    expect(el.querySelector('[role=dialog]')).toBeNull();
    expect(TestBed.inject(ToastService).toasts().at(-1)?.message).toContain('→ 8');
  });

  it('keeps the adjust dialog open with a field error for an invalid quantity', async () => {
    const { fixture, el } = await render();
    rows(el)[0].querySelector<HTMLButtonElement>('[aria-label^="Adjust stock of"]')!.click();
    await settle(fixture);
    const dialog = el.querySelector('[role=dialog]')!;
    dialog.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await settle(fixture);
    expect(el.querySelector('[role=dialog]')).not.toBeNull();
    expect(dialog.textContent).toContain('Enter a whole number of units');
  });

  it('adds stock to the selected variants', async () => {
    const { fixture, el } = await render();
    rows(el)[0].querySelector<HTMLInputElement>('input.checkbox')!.click();
    rows(el)[1].querySelector<HTMLInputElement>('input.checkbox')!.click();
    await settle(fixture);
    [...el.querySelectorAll<HTMLButtonElement>('[aria-label="Bulk actions"] button')].find((b) => b.textContent?.includes('Add stock'))!.click();
    await settle(fixture);
    const dialog = el.querySelector('[role=dialog]')!;
    type(dialog.querySelector<HTMLInputElement>('#add-quantity')!, '12');
    await settle(fixture);
    dialog.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await settle(fixture);
    expect(TestBed.inject(ToastService).toasts().at(-1)?.message).toBe('Stock added to 2 variants.');
    expect(el.querySelector('[aria-label="Bulk actions"]')).toBeNull();
  });

  it('shows the history of a variant', async () => {
    const { fixture, el } = await render();
    rows(el)[0].querySelector<HTMLButtonElement>('[aria-label^="History of"]')!.click();
    await settle(fixture);
    const dialog = el.querySelector('[role=dialog]')!;
    expect(dialog.textContent).toContain('Stock history');
    expect(dialog.querySelector('[aria-label="Stock movements"]')).not.toBeNull();
  });

  it.each(['staff'] as UserRole[])('lets %s adjust stock', async (role) => {
    const { el } = await render(role);
    expect(el.querySelector('input.checkbox')).not.toBeNull();
    expect(el.querySelector('[aria-label^="Adjust stock of"]')).not.toBeNull();
    expect(el.textContent).not.toContain('Only Owners, Admins and Staff can adjust stock.');
  });

  it('is read-only for viewers and says so', async () => {
    const { el } = await render('viewer');
    expect(el.textContent).toContain('Only Owners, Admins and Staff can adjust stock.');
    expect(el.querySelector('input.checkbox')).toBeNull();
    expect(el.querySelector('input[aria-label^="Available stock"]')).toBeNull();
    expect(el.querySelector('[aria-label^="Adjust stock of"]')).toBeNull();
    expect(el.querySelector('[aria-label^="History of"]')).not.toBeNull();
    expect(rows(el)).toHaveLength(10);
    expect(el.textContent).toContain('Export CSV');
  });
});
