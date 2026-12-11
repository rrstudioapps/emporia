import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { useInstantMocks } from '../../../testing/mock-latency';
import { signInForTest } from '../../../testing/session';
import { AccessService } from '../../core/auth/access.service';
import { UserRole } from '../../core/auth/auth.models';
import { getStoreData } from '../../core/mock/store-data';
import { StoreState } from '../../core/mock/store-state';
import { ProductsApi } from './data-access/products.api';
import { MockProductsApi } from './data-access/products.api.mock';
import { ProductFormPage } from './product-form.page';

describe('ProductFormPage', () => {
  useInstantMocks();
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  async function render(id: string | null, preview: UserRole | null = null) {
    const params = id ? { id } : {};
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        signInForTest('owner'),
        MockProductsApi,
        { provide: ProductsApi, useExisting: MockProductsApi },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap(params)), snapshot: { paramMap: convertToParamMap(params) } },
        },
      ],
    });
    TestBed.inject(AccessService).setPreview(preview);
    const fixture = TestBed.createComponent(ProductFormPage);
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement, page: fixture.componentInstance };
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
    const input = el.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const withVariants = () => getStoreData().products.find((p) => p.variants.length > 3 && p.status === 'active')!;

  it('shows an empty form for a new product, with no stats and a single default variant', async () => {
    const { el } = await render(null);
    expect(el.querySelector('h1')?.textContent).toContain('New product');
    expect(el.querySelector<HTMLInputElement>('#product-name')!.value).toBe('');
    expect(el.textContent).toContain('No options');
    expect(el.querySelector('#sales-title')).toBeNull();
    expect(el.querySelector<HTMLInputElement>('#single-stock')!.value).toBe('0');
  });

  it('shows the validation messages instead of creating an invalid product', async () => {
    const { fixture, el } = await render(null);
    el.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await settle(fixture);
    expect(el.textContent).toContain('Enter a product name');
    expect(el.textContent).toContain('Enter a price greater than zero');
    expect(el.textContent).toContain('Choose a category');
    expect(el.textContent).toContain('Enter the SKU');
  });

  it('computes margin and profit while typing and flags a compare-at price that is not higher', async () => {
    const { fixture, el } = await render(null);
    type(el, '#product-price', '100');
    type(el, '#product-cost', '40');
    await settle(fixture);
    expect(el.textContent).toContain('Margin 60%');
    expect(el.textContent).toContain('€60.00');
    type(el, '#product-compare', '90');
    el.querySelector<HTMLInputElement>('#product-compare')!.dispatchEvent(new Event('blur'));
    await settle(fixture);
    expect(el.textContent).toContain('The compare-at price must be greater than the price');
  });

  it('generates the combinations from option values given as chips, with proposed SKUs', async () => {
    const { fixture, el } = await render(null);
    type(el, '#product-sku', 'tee-9');
    el.querySelector<HTMLButtonElement>('.card-header button')!.click();
    await settle(fixture);
    type(el, '#option-name-n1', 'Size');
    const valueInput = () => el.querySelector<HTMLInputElement>('#option-value-n1')!;
    for (const v of ['S', 'M', 'L']) {
      type(el, '#option-value-n1', v);
      valueInput().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      await settle(fixture);
    }
    const items = [...el.querySelectorAll('[aria-label=Variants] li')];
    expect(items).toHaveLength(3);
    expect(el.querySelector<HTMLInputElement>('[aria-label="SKU for M"]')!.value).toBe('TEE-9-M');
    // A combination is removed.
    el.querySelector<HTMLButtonElement>('[aria-label="Remove L"]')!.click();
    await settle(fixture);
    expect(el.querySelectorAll('[aria-label=Variants] li')).toHaveLength(2);
    expect(el.textContent).toContain('Restore 1 removed');
  });

  it('loads an existing product with its stats, variants and latest orders linking to the order', async () => {
    const p = withVariants();
    const { el } = await render(p.id);
    expect(el.querySelector('h1')?.textContent).toContain(p.name);
    expect(el.querySelector<HTMLInputElement>('#product-name')!.value).toBe(p.name);
    expect(el.querySelector<HTMLSelectElement>('#product-category')!.value).toBe(p.category);
    expect(el.querySelectorAll('[aria-label=Variants] li')).toHaveLength(p.variants.length);
    expect(el.querySelector('#sales-title')).not.toBeNull();
    const orderLink = el.querySelector<HTMLAnchorElement>('[aria-label="Latest orders"] a');
    if (orderLink) expect(orderLink.getAttribute('href')).toMatch(/^\/orders\/ord_/);
    expect(el.textContent).toContain('Units sold');
  });

  it('enables Save only after a change, and saves it with a toast', async () => {
    const p = withVariants();
    const { fixture, el } = await render(p.id);
    const save = () => [...el.querySelectorAll<HTMLButtonElement>('button[type=submit]')].find((b) => b.textContent?.includes('Save'))!;
    expect(save().disabled).toBe(true);
    type(el, '#product-price', '77.00');
    await settle(fixture);
    expect(save().disabled).toBe(false);
    save().click();
    await settle(fixture);
    expect(TestBed.inject(StoreState).product(p.id)!.price).toBe(7700);
    expect(save().disabled).toBe(true);
  });

  it('asks before leaving with unsaved changes and not otherwise', async () => {
    const p = withVariants();
    const { fixture, el, page } = await render(p.id);
    expect(page.canLeave()).toBe(true);
    type(el, '#product-name', 'Something else');
    await settle(fixture);
    const answer = page.canLeave() as Promise<boolean>;
    await settle(fixture);
    expect(el.textContent).toContain('Discard unsaved changes?');
    [...el.querySelectorAll<HTMLButtonElement>('[role=dialog] button')].find((b) => b.textContent?.includes('Keep editing'))!.click();
    expect(await answer).toBe(false);
    const again = page.canLeave() as Promise<boolean>;
    await settle(fixture);
    [...el.querySelectorAll<HTMLButtonElement>('[role=dialog] button')].find((b) => b.textContent?.includes('Discard'))!.click();
    expect(await again).toBe(true);
  });

  it('warns that past orders stay when deleting a product that has orders', async () => {
    const p = withVariants();
    const { fixture, el } = await render(p.id);
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.includes('Delete'))!.click();
    await settle(fixture);
    const dialog = el.querySelector('[role=dialog]')!;
    expect(dialog.textContent).toContain('Past');
    expect(dialog.textContent).toContain('orders keep what was bought');
  });

  it.each(['staff', 'viewer'] as UserRole[])('shows %s a read-only view with the permission note and no edit buttons', async (role) => {
    const p = withVariants();
    const { el } = await render(p.id, role);
    expect(el.textContent).toContain('Only Owners and Admins can edit products.');
    expect(el.querySelector('form')).toBeNull();
    expect(el.querySelector('input')).toBeNull();
    expect([...el.querySelectorAll('button')].some((b) => /Delete|Save|Create/.test(b.textContent ?? ''))).toBe(false);
    expect(el.querySelectorAll('[aria-label=Variants] li')).toHaveLength(p.variants.length);
    expect(el.textContent).toContain(p.name);
  });

  it('shows "Product not found" for an unknown id', async () => {
    const { el } = await render('prd_999');
    expect(el.querySelector('h1')?.textContent).toContain('Product not found');
  });
});
