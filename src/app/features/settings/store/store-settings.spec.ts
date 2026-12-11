import { TestBed } from '@angular/core/testing';
import { useInstantMocks } from '../../../../testing/mock-latency';
import { signInForTest } from '../../../../testing/session';
import { AccessService } from '../../../core/auth/access.service';
import { UserRole } from '../../../core/auth/auth.models';
import { StoreSettingsApi } from '../../store/data-access/store-settings.api';
import { MockStoreSettingsApi } from '../../store/data-access/store-settings.api.mock';
import { StoreSettings } from './store-settings';

describe('StoreSettings', () => {
  useInstantMocks();
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  const settle = async (f: { whenStable(): Promise<unknown>; detectChanges(): void }) => {
    f.detectChanges();
    await f.whenStable();
    await new Promise((r) => setTimeout(r, 30));
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
  };
  async function render(preview: UserRole | null = null) {
    TestBed.configureTestingModule({
      providers: [signInForTest('owner'), MockStoreSettingsApi, { provide: StoreSettingsApi, useExisting: MockStoreSettingsApi }],
    });
    TestBed.inject(AccessService).setPreview(preview);
    const fixture = TestBed.createComponent(StoreSettings);
    await settle(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }
  const type = (el: HTMLElement, sel: string, v: string) => {
    const i = el.querySelector<HTMLInputElement>(sel)!;
    i.value = v;
    i.dispatchEvent(new Event('input'));
  };
  const button = (el: HTMLElement, text: string) => [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === text)!;

  it('shows five cards for the owner, each with its own Save, and no low-stock threshold', async () => {
    const { el } = await render();
    for (const t of ['Store details', 'Shipping', 'Taxes', 'Payments', 'Checkout']) expect(el.textContent).toContain(t);
    for (const b of ['Save details', 'Save shipping', 'Save taxes', 'Save payments', 'Save checkout']) expect(button(el, b)).toBeTruthy();
    expect(el.textContent).not.toContain('Only the Owner');
    expect(el.textContent).not.toContain('hreshold (units)');
    expect(el.querySelector<HTMLInputElement>('#store-currency')!.readOnly).toBe(true);
    expect(el.querySelectorAll('[aria-label="Shipping zones"] > li')).toHaveLength(3);
    expect(el.querySelector<HTMLInputElement>('#tax-IT')!.value).toBe('22');
  });

  it('enables Save only after a change and saves the details', async () => {
    const { fixture, el } = await render();
    expect(button(el, 'Save details').disabled).toBe(true);
    type(el, '#store-name', 'My Shop');
    type(el, '#store-prefix', 'EM-');
    await settle(fixture);
    expect(el.textContent).toContain('numbered EM-1001');
    button(el, 'Save details').click();
    await settle(fixture);
    expect(button(el, 'Save details').disabled).toBe(true);
    expect(JSON.parse(localStorage.getItem('emporia.mock.storeSettings')!).details.name).toBe('My Shop');
  });

  it('shows validation messages and does not save', async () => {
    const { fixture, el } = await render();
    type(el, '#store-name', '');
    type(el, '#tax-IT', '120');
    await settle(fixture);
    button(el, 'Save details').click();
    await settle(fixture);
    expect(el.textContent).toContain('Enter the store name');
    expect(el.textContent).toContain('Italy: enter a rate from 0 to 40%');
    expect(localStorage.getItem('emporia.mock.storeSettings')).toBeNull();
  });

  it('adds a zone with a rate in dialogs and saves the shipping card', async () => {
    const { fixture, el } = await render();
    button(el, 'Add zone').click();
    await settle(fixture);
    type(el, '#zone-name', 'Switzerland');
    [...el.querySelectorAll<HTMLInputElement>('[role=dialog] input[type=checkbox]')].find((c) => c.parentElement?.textContent?.includes('Switzerland'))!.click();
    await settle(fixture);
    el.querySelector<HTMLButtonElement>('[role=dialog] button[type=submit]')!.click();
    await settle(fixture);
    expect(el.querySelector('[role=dialog]')!.textContent).toContain('Add rate');
    type(el, '#rate-name', 'Standard');
    type(el, '#rate-price', '9.90');
    await settle(fixture);
    el.querySelector<HTMLButtonElement>('[role=dialog] button[type=submit]')!.click();
    await settle(fixture);
    expect(el.querySelector('[aria-label="Zone Switzerland"]')!.textContent).toContain('€9.90');
    button(el, 'Save shipping').click();
    await settle(fixture);
    expect(JSON.parse(localStorage.getItem('emporia.mock.storeSettings')!).shipping.zones).toHaveLength(4);
  });

  it('admins, staff and viewers read it only', async () => {
    for (const role of ['admin', 'staff', 'viewer'] as const) {
      TestBed.resetTestingModule();
      const { el } = await render(role);
      expect(el.textContent).toContain('Only the Owner can change store settings.');
      expect(el.querySelector('button[type=submit]')).toBeNull();
      expect(el.querySelector('[aria-label="Delete zone Italy"]')).toBeNull();
      expect(el.querySelector<HTMLFieldSetElement>('fieldset')!.disabled).toBe(true);
      expect(el.querySelector<HTMLInputElement>('#store-name')!.matches(':disabled')).toBe(true);
    }
  });
});
