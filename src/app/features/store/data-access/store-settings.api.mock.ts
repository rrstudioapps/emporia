import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AccessService } from '../../../core/auth/access.service';
import { mockForbidden } from '../../../core/mock/mock-access';
import { mockError, mockResponse } from '../../../core/mock/mock-response';
import { storage } from '../../../core/storage/local-storage';
import { StoreSettingsApi } from './store-settings.api';
import {
  CheckoutSettings,
  DEFAULT_STORE_SETTINGS,
  PaymentSettings,
  ShippingSettings,
  StoreDetails,
  StoreSettings,
  TaxSettings,
} from './store-settings.models';
import {
  validateCheckout,
  validateDetails,
  validatePayments,
  validateShipping,
  validateTaxes,
} from './store-settings.validation';

const KEY = 'mock.storeSettings';

/** A saved section is usable if it exists and passes the check (a corrupted save must not break the page). */
function valid<T>(value: T | undefined, check: (value: T) => string | null): value is T {
  try {
    return !!value && check(value) === null;
  } catch {
    return false;
  }
}

const copy = <T>(value: T): T => structuredClone(value);

/**
 * Fake store settings backend. They live in their own localStorage space
 * (`emporia.mock.storeSettings`), separate from the store state because they change neither orders nor stock.
 * Like a real server it answers 403 to whoever lacks `store.manage` (only the owner) and 422 to invalid
 * fields. A missing or unreadable section in the save falls back to the default value.
 */
@Injectable()
export class MockStoreSettingsApi extends StoreSettingsApi {
  private readonly access = inject(AccessService);

  get(): Observable<StoreSettings> {
    return mockResponse(() => this.read());
  }

  updateDetails(details: StoreDetails): Observable<StoreDetails> {
    return this.save('details', details, validateDetails, (d) => ({
      ...d,
      name: d.name.trim(),
      contactEmail: d.contactEmail.trim(),
    }));
  }

  updateShipping(shipping: ShippingSettings): Observable<ShippingSettings> {
    return this.save('shipping', shipping, validateShipping, (s) => ({
      zones: s.zones.map((z) => ({
        ...z,
        name: z.name.trim(),
        rates: z.rates.map((r) => ({ ...r, name: r.name.trim() })),
      })),
    }));
  }

  updateTaxes(taxes: TaxSettings): Observable<TaxSettings> {
    return this.save('taxes', taxes, validateTaxes, (t) => t);
  }

  updatePayments(payments: PaymentSettings): Observable<PaymentSettings> {
    return this.save('payments', payments, validatePayments, (p) => ({
      ...p,
      bankTransferInstructions: p.bankTransferInstructions.trim(),
    }));
  }

  updateCheckout(checkout: CheckoutSettings): Observable<CheckoutSettings> {
    return this.save('checkout', checkout, validateCheckout, (c) => c);
  }

  // ── Internal ───────────────────────────────────────────────────────────

  private save<K extends keyof StoreSettings>(
    section: K,
    value: StoreSettings[K],
    validate: (value: StoreSettings[K]) => string | null,
    clean: (value: StoreSettings[K]) => StoreSettings[K],
  ): Observable<StoreSettings[K]> {
    const denied = mockForbidden(this.access, 'store.manage');
    if (denied) return denied;
    const invalid = validate(value);
    if (invalid) return mockError(invalid, 422);
    return mockResponse(() => {
      const saved = clean(copy(value));
      storage.set(KEY, { ...this.read(), [section]: saved });
      return copy(saved);
    });
  }

  /** The save, with missing or malformed sections replaced by the default ones. */
  private read(): StoreSettings {
    const saved = storage.get<Partial<StoreSettings> | null>(KEY, null);
    const out = copy(DEFAULT_STORE_SETTINGS);
    if (!saved || typeof saved !== 'object') return out;
    if (valid(saved.details, validateDetails)) out.details = saved.details;
    if (valid(saved.shipping, validateShipping)) out.shipping = saved.shipping;
    if (valid(saved.taxes, validateTaxes)) out.taxes = saved.taxes;
    if (valid(saved.payments, validatePayments)) out.payments = saved.payments;
    if (valid(saved.checkout, validateCheckout)) out.checkout = saved.checkout;
    return out;
  }
}
