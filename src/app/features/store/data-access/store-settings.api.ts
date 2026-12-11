import { Observable } from 'rxjs';
import {
  CheckoutSettings,
  PaymentSettings,
  ShippingSettings,
  StoreDetails,
  StoreSettings,
  TaxSettings,
} from './store-settings.models';

/**
 * Store settings contract. Each section is read together with the others and saved on its own.
 * Errors the UI expects: 403 (needs `store.manage`, owner only) and 422 (invalid field).
 * Changing taxes or shipping does not touch the totals of orders already placed.
 */
export abstract class StoreSettingsApi {
  abstract get(): Observable<StoreSettings>;
  abstract updateDetails(details: StoreDetails): Observable<StoreDetails>;
  abstract updateShipping(shipping: ShippingSettings): Observable<ShippingSettings>;
  abstract updateTaxes(taxes: TaxSettings): Observable<TaxSettings>;
  abstract updatePayments(payments: PaymentSettings): Observable<PaymentSettings>;
  abstract updateCheckout(checkout: CheckoutSettings): Observable<CheckoutSettings>;
}
