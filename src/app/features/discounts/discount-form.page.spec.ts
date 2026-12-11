import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { useInstantMocks } from '../../../testing/mock-latency';
import { signInForTest } from '../../../testing/session';
import { AccessService } from '../../core/auth/access.service';
import { UserRole } from '../../core/auth/auth.models';
import { StoreState } from '../../core/mock/store-state';
import { DiscountsApi } from './data-access/discounts.api';
import { MockDiscountsApi } from './data-access/discounts.api.mock';
import { DiscountFormPage } from './discount-form.page';

describe('DiscountFormPage', () => {
  useInstantMocks();
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  async function render(id: string | null, preview: UserRole | null = null) {
    const params = id ? { id } : {};
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        signInForTest('owner'),
        MockDiscountsApi,
        { provide: DiscountsApi, useExisting: MockDiscountsApi },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap(params)), snapshot: { paramMap: convertToParamMap(params) } },
        },
      ],
    });
    TestBed.inject(AccessService).setPreview(preview);
    const fixture = TestBed.createComponent(DiscountFormPage);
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
  const summary = (el: HTMLElement) => el.querySelector('[data-testid=discount-summary]')!.textContent!.trim();
  const button = (el: HTMLElement, text: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === text)!;

  it('shows an empty form for a new code, with no stats', async () => {
    const { el } = await render(null);
    expect(el.querySelector('h1')?.textContent).toContain('New discount');
    expect(el.querySelector<HTMLInputElement>('#discount-code')!.value).toBe('');
    expect(el.querySelector('[aria-label="Discount statistics"]')).toBeNull();
    expect(button(el, 'Generate')).toBeTruthy();
  });

  it('writes the code in capitals with only letters, numbers and dashes, and can generate one', async () => {
    const { fixture, el } = await render(null);
    type(el, '#discount-code', 'spring 15%');
    await settle(fixture);
    expect(el.querySelector<HTMLInputElement>('#discount-code')!.value).toBe('SPRING15');
    button(el, 'Generate').click();
    await settle(fixture);
    expect(el.querySelector<HTMLInputElement>('#discount-code')!.value).toMatch(/^SAVE-[A-Z0-9]{6}$/);
  });

  it('builds the readable summary while typing', async () => {
    const { fixture, el } = await render(null);
    type(el, '#discount-value', '15');
    el.querySelector<HTMLInputElement>('input[name=discount-scope][type=radio]:nth-of-type(1)');
    [...el.querySelectorAll<HTMLInputElement>('input[name=discount-scope]')][1].click();
    await settle(fixture);
    [...el.querySelectorAll<HTMLInputElement>('fieldset input[type=checkbox]')].find((c) => c.parentElement?.textContent?.includes('Apparel'))!.click();
    [...el.querySelectorAll<HTMLInputElement>('input[name=discount-minimum]')][1].click();
    await settle(fixture);
    type(el, '#discount-min', '50');
    type(el, '#discount-limit', '100');
    type(el, '#discount-start', '2026-11-20');
    type(el, '#discount-end', '2026-12-01');
    await settle(fixture);
    expect(summary(el)).toBe('15% off Apparel · min. €50.00 · 100 uses · Nov 20 – Dec 1');
  });

  it('shows the validation messages and creates nothing', async () => {
    const { fixture, el } = await render(null);
    el.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await settle(fixture);
    expect(el.textContent).toContain('Enter a code');
    expect(el.textContent).toContain('Enter a whole number from 1 to 100');
    expect(TestBed.inject(StoreState).discount('AUTUMN15')).toBeUndefined();
  });

  it('flags an end date that is not after the start date', async () => {
    const { fixture, el } = await render(null);
    type(el, '#discount-start', '2026-11-20');
    type(el, '#discount-end', '2026-11-20');
    el.querySelector<HTMLInputElement>('#discount-end')!.dispatchEvent(new Event('blur'));
    await settle(fixture);
    expect(el.textContent).toContain('The end date must be after the start date');
  });

  it('creates a code and tells the user a duplicate already exists', async () => {
    const { fixture, el } = await render(null);
    type(el, '#discount-code', 'WELCOME10');
    type(el, '#discount-value', '10');
    await settle(fixture);
    el.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await settle(fixture);
    expect(el.querySelector('[role=alert]')!.textContent).toContain('already exists');
    type(el, '#discount-code', 'AUTUMN15');
    await settle(fixture);
    el.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await settle(fixture);
    expect(TestBed.inject(StoreState).discount('AUTUMN15')?.value).toBe(10);
  });

  it('loads an existing code with its stats and latest orders linking to the order', async () => {
    const { el } = await render('BLACKFRIDAY25');
    expect(el.querySelector('h1')?.textContent).toContain('BLACKFRIDAY25');
    expect(el.querySelector<HTMLInputElement>('#discount-code')!.readOnly).toBe(true);
    expect(el.querySelector<HTMLInputElement>('#discount-value')!.value).toBe('25');
    expect(el.querySelector('[aria-label="Discount statistics"]')!.textContent).toContain('Revenue');
    expect(el.querySelector('[aria-label="Discount statistics"]')!.textContent).toContain('Discount given');
    const orderLink = el.querySelector<HTMLAnchorElement>('[aria-label="Orders with this code"] a');
    expect(orderLink!.getAttribute('href')).toMatch(/^\/orders\/ord_/);
    expect(el.querySelectorAll('[aria-label="Orders with this code"] li')).toHaveLength(10);
  });

  it('enables Save only after a change, saves it and asks before leaving with unsaved changes', async () => {
    const { fixture, el, page } = await render('WELCOME10');
    const save = () => [...el.querySelectorAll<HTMLButtonElement>('button[type=submit]')].find((b) => b.textContent?.includes('Save'))!;
    expect(save().disabled).toBe(true);
    expect(page.canLeave()).toBe(true);
    type(el, '#discount-value', '12');
    await settle(fixture);
    expect(save().disabled).toBe(false);
    const answer = page.canLeave() as Promise<boolean>;
    fixture.detectChanges();
    expect(el.textContent).toContain('Discard unsaved changes?');
    button(el, 'Keep editing').click();
    expect(await answer).toBe(false);
    save().click();
    await settle(fixture);
    expect(TestBed.inject(StoreState).discount('WELCOME10')!.value).toBe(12);
    expect(save().disabled).toBe(true);
    expect(page.canLeave()).toBe(true);
  });

  it('disables and enables the code', async () => {
    const { fixture, el } = await render('WELCOME10');
    button(el, 'Disable').click();
    await settle(fixture);
    expect(el.textContent).toContain('Disabled');
    expect(button(el, 'Enable')).toBeTruthy();
    button(el, 'Enable').click();
    await settle(fixture);
    expect(el.querySelector('h1')!.parentElement!.textContent).toContain('Active');
  });

  it('shows a not found page for an unknown code', async () => {
    const { el } = await render('NOPE');
    expect(el.textContent).toContain('Discount code not found');
  });

  it('staff and viewers see a read-only view, with stats and the line about who can manage', async () => {
    for (const role of ['staff', 'viewer'] as const) {
      TestBed.resetTestingModule();
      const { el } = await render('WELCOME10', role);
      expect(el.textContent).toContain('Only Owners and Admins can manage discounts.');
      expect(el.querySelector('#discount-code')).toBeNull();
      expect(el.querySelector('button[type=submit]')).toBeNull();
      expect(el.querySelector('[aria-label="Discount statistics"]')).not.toBeNull();
      expect(el.querySelector('[aria-label="Orders with this code"]')).not.toBeNull();
      expect(summary(el)).toContain('10% off');
    }
  });
});
