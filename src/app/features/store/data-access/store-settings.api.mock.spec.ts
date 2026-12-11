import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { useInstantMocks } from '../../../../testing/mock-latency';
import { signInForTest } from '../../../../testing/session';
import { UserRole } from '../../../core/auth/auth.models';
import { MockStoreSettingsApi } from './store-settings.api.mock';
import { DEFAULT_STORE_SETTINGS, StoreSettings } from './store-settings.models';
import { validateShipping, validateTaxes } from './store-settings.validation';
import { COUNTRIES } from '../../../core/mock/store-names';

describe('MockStoreSettingsApi', () => {
  useInstantMocks();
  let api: MockStoreSettingsApi;
  const setup = (role: UserRole = 'owner') => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [MockStoreSettingsApi, signInForTest(role)] });
    api = TestBed.inject(MockStoreSettingsApi);
  };
  beforeEach(() => {
    localStorage.clear();
    setup();
  });
  afterEach(() => localStorage.clear());

  const status = (call: Promise<unknown>) => call.then(() => 0, (e: { status: number }) => e.status);
  const get = () => firstValueFrom(api.get());
  const fresh = (): StoreSettings => structuredClone(DEFAULT_STORE_SETTINGS);

  it('starts with credible defaults: EUR, VAT for every country in the data, three zones', async () => {
    const s = await get();
    expect(s.details.currency).toBe('EUR');
    expect(s.shipping.zones.map((z) => z.name)).toEqual(['Italy', 'European Union', 'Rest of world']);
    for (const c of COUNTRIES) expect(s.taxes.rates.find((r) => r.country === c.code)!.rate).toBe(c.taxRate * 100);
    expect(validateShipping(s.shipping)).toBeNull();
    expect(validateTaxes(s.taxes)).toBeNull();
  });

  it('saves each section on its own and keeps it after a reload', async () => {
    const s = fresh();
    await firstValueFrom(api.updateDetails({ ...s.details, name: ' Shop ', orderPrefix: 'EM-' }));
    await firstValueFrom(api.updateCheckout({ customerAccounts: 'required', orderNotes: false }));
    setup();
    const r = await get();
    expect(r.details.name).toBe('Shop');
    expect(r.details.orderPrefix).toBe('EM-');
    expect(r.checkout).toEqual({ customerAccounts: 'required', orderNotes: false });
    expect(r.taxes).toEqual(s.taxes);
  });

  it('answers 422 for invalid sections', async () => {
    const s = fresh();
    expect(await status(firstValueFrom(api.updateDetails({ ...s.details, name: '' })))).toBe(422);
    expect(await status(firstValueFrom(api.updateDetails({ ...s.details, contactEmail: 'nope' })))).toBe(422);
    expect(await status(firstValueFrom(api.updateDetails({ ...s.details, timezone: 'Mars/Base' })))).toBe(422);
    expect(await status(firstValueFrom(api.updateDetails({ ...s.details, orderPrefix: 'TOOLONG' })))).toBe(422);
    const zones = s.shipping.zones;
    expect(await status(firstValueFrom(api.updateShipping({ zones: [] })))).toBe(422);
    expect(await status(firstValueFrom(api.updateShipping({ zones: [{ ...zones[0], countries: [] }, zones[1]] })))).toBe(422);
    expect(await status(firstValueFrom(api.updateShipping({ zones: [zones[0], { ...zones[1], countries: ['IT'] }] })))).toBe(422);
    expect(await status(firstValueFrom(api.updateShipping({ zones: [{ ...zones[0], rates: [] }] })))).toBe(422);
    expect(await status(firstValueFrom(api.updateShipping({ zones: [zones[0], { ...zones[2], name: 'Italy' }] })))).toBe(422);
    expect(await status(firstValueFrom(api.updateTaxes({ ...s.taxes, rates: [{ country: 'IT', rate: 120 }] })))).toBe(422);
    expect(await status(firstValueFrom(api.updateTaxes({ ...s.taxes, rates: [{ country: 'IT', rate: 1.234 }] })))).toBe(422);
    expect(await status(firstValueFrom(api.updatePayments({ ...s.payments, card: false, paypal: false, bankTransfer: false })))).toBe(422);
    expect(await status(firstValueFrom(api.updatePayments({ ...s.payments, bankTransferInstructions: ' ' })))).toBe(422);
    expect(await status(firstValueFrom(api.updateCheckout({ customerAccounts: 'maybe' as never, orderNotes: true })))).toBe(422);
    expect((await get()).details.name).toBe(s.details.name);
  });

  it('only the owner can change anything: 403 for admin, staff and viewer, who can still read', async () => {
    const s = fresh();
    for (const role of ['admin', 'staff', 'viewer'] as const) {
      setup(role);
      expect((await get()).details.name).toBe(s.details.name);
      expect(await status(firstValueFrom(api.updateDetails(s.details)))).toBe(403);
      expect(await status(firstValueFrom(api.updateShipping(s.shipping)))).toBe(403);
      expect(await status(firstValueFrom(api.updateTaxes(s.taxes)))).toBe(403);
      expect(await status(firstValueFrom(api.updatePayments(s.payments)))).toBe(403);
      expect(await status(firstValueFrom(api.updateCheckout(s.checkout)))).toBe(403);
    }
  });

  it('ignores a damaged saved state', async () => {
    localStorage.setItem('emporia.mock.storeSettings', JSON.stringify({ shipping: { zones: [{ name: 1 }] }, details: 5, taxes: null }));
    expect((await get()).shipping.zones).toHaveLength(3);
  });
});
