import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { useInstantMocks } from '../../../testing/mock-latency';
import { signInForTest } from '../../../testing/session';
import { AccessService } from '../../core/auth/access.service';
import { UserRole } from '../../core/auth/auth.models';
import { getStoreData } from '../../core/mock/store-data';
import { ToastService } from '../../shared/ui/toast.service';
import { ProductsApi } from './data-access/products.api';
import { MockProductsApi } from './data-access/products.api.mock';
import { ProductsPage } from './products.page';

describe('ProductsPage', () => {
  useInstantMocks();
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  async function render(preview: UserRole | null = null) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        signInForTest('owner'),
        MockProductsApi,
        { provide: ProductsApi, useExisting: MockProductsApi },
      ],
    });
    TestBed.inject(AccessService).setPreview(preview);
    const fixture = TestBed.createComponent(ProductsPage);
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
  const select = (i: number, el: HTMLElement) =>
    rows(el)[i].querySelector<HTMLInputElement>('input.checkbox')!.click();

  it('lists the first page with real links, SKUs, prices and the counts on the tabs', async () => {
    const { el } = await render();
    expect(rows(el)).toHaveLength(10);
    const products = getStoreData().products;
    expect(tab(el, 'All').textContent).toContain(String(products.length));
    expect(tab(el, 'Draft').textContent).toContain(String(products.filter((p) => p.status === 'draft').length));
    const first = rows(el)[0];
    expect(first.querySelector<HTMLAnchorElement>('a[href^="/products/prd_"]')).not.toBeNull();
    expect(first.textContent).toMatch(/[A-Z]{3}-\d{3}/);
    expect(first.textContent).toMatch(/€[\d,]+\.\d{2}/);
    expect(first.textContent).toMatch(/in stock|Out of stock/);
    expect(first.querySelector('.badge')).not.toBeNull();
  });

  it('shows aria-sort on the sortable columns and flips it on click', async () => {
    const { fixture, el } = await render();
    const headers = [...el.querySelectorAll('th')];
    const name = headers.find((h) => h.textContent?.includes('Product'))!;
    const sold = headers.find((h) => h.textContent?.includes('Sold'))!;
    expect(name.getAttribute('aria-sort')).toBe('ascending');
    expect(sold.getAttribute('aria-sort')).toBe('none');
    name.querySelector('button')!.click();
    await settle(fixture);
    expect(name.getAttribute('aria-sort')).toBe('descending');
    sold.querySelector('button')!.click();
    await settle(fixture);
    expect(sold.getAttribute('aria-sort')).toBe('descending');
    expect(name.getAttribute('aria-sort')).toBe('none');
  });

  it('filters by the Draft tab', async () => {
    const { fixture, el } = await render();
    tab(el, 'Draft').click();
    await settle(fixture);
    expect(tab(el, 'Draft').getAttribute('aria-selected')).toBe('true');
    expect(rows(el).every((r) => r.textContent?.includes('Draft'))).toBe(true);
  });

  it('shows the empty state with a reset button when nothing matches', async () => {
    const { fixture, el } = await render();
    const search = el.querySelector<HTMLInputElement>('input[type=search]')!;
    search.value = 'zzz-no-match';
    search.dispatchEvent(new Event('input'));
    await new Promise((r) => setTimeout(r, 350));
    await settle(fixture);
    expect(el.textContent).toContain('No products match these filters');
    el.querySelector<HTMLButtonElement>('tbody button')!.click();
    await new Promise((r) => setTimeout(r, 350));
    await settle(fixture);
    expect(rows(el)).toHaveLength(10);
  });

  it('shows an error with Retry when the list fails to load', async () => {
    const { fixture, el } = await render();
    localStorage.setItem('emporia.mock.settings', JSON.stringify({ slowNetwork: false, failRequests: true }));
    const { updateMockSettings } = await import('../../core/mock/mock-settings');
    updateMockSettings({ failRequests: true });
    tab(el, 'Active').click();
    await settle(fixture);
    expect(el.querySelector('[role=alert]')?.textContent).toContain('Simulated server error');
    updateMockSettings({ failRequests: false });
    el.querySelector<HTMLButtonElement>('[role=alert] button')!.click();
    await settle(fixture);
    expect(el.querySelector('[role=alert]')).toBeNull();
  });

  it('offers the bulk actions and the New product button to roles with products.write', async () => {
    const { fixture, el } = await render();
    expect(el.querySelector('a[href="/products/new"]')).not.toBeNull();
    select(0, el);
    await settle(fixture);
    const bulk = el.querySelector('[aria-label="Bulk actions"]')!;
    const labels = [...bulk.querySelectorAll('button')].map((b) => b.textContent?.trim());
    expect(labels).toEqual(expect.arrayContaining(['Set active', 'Set as draft', 'Archive', 'Delete']));
  });

  it('archives the selected products and reports how many', async () => {
    const { fixture, el } = await render();
    tab(el, 'Active').click();
    await settle(fixture);
    select(0, el);
    select(1, el);
    await settle(fixture);
    [...el.querySelectorAll<HTMLButtonElement>('[aria-label="Bulk actions"] button')]
      .find((b) => b.textContent?.includes('Archive'))!
      .click();
    await settle(fixture);
    expect(TestBed.inject(ToastService).toasts().at(-1)?.message).toBe('2 products archived.');
    expect(el.querySelector('[aria-label="Bulk actions"]')).toBeNull();
  });

  it('asks for confirmation before deleting and deletes after it', async () => {
    const { fixture, el } = await render();
    select(0, el);
    await settle(fixture);
    [...el.querySelectorAll<HTMLButtonElement>('[aria-label="Bulk actions"] button')]
      .find((b) => b.textContent?.includes('Delete'))!
      .click();
    await settle(fixture);
    const dialog = el.querySelector('[role=dialog]')!;
    expect(dialog.textContent).toContain('Delete product?');
    dialog.querySelector<HTMLButtonElement>('.btn-danger')!.click();
    await settle(fixture);
    expect(el.querySelector('[role=dialog]')).toBeNull();
    expect(TestBed.inject(ToastService).toasts().at(-1)?.message).toBe('1 product deleted.');
    expect(tab(el, 'All').textContent).toContain(String(getStoreData().products.length - 1));
  });

  it.each(['staff', 'viewer'] as UserRole[])('hides selection, bulk actions and New product from %s', async (role) => {
    const { el } = await render(role);
    expect(el.querySelector('a[href="/products/new"]')).toBeNull();
    expect(el.querySelector('input.checkbox')).toBeNull();
    expect(rows(el)).toHaveLength(10);
    expect(el.textContent).toContain('Export CSV');
  });
});
