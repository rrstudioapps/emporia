import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../../../core/api/api.config';
import { StoreSettingsApi } from './store-settings.api';
import {
  CheckoutSettings,
  PaymentSettings,
  ShippingSettings,
  StoreDetails,
  StoreSettings,
  TaxSettings,
} from './store-settings.models';

/**
 * Expects:
 *   GET {baseUrl}/settings/store                → StoreSettings
 *   PUT {baseUrl}/settings/store/details        StoreDetails → StoreDetails
 *   PUT {baseUrl}/settings/store/shipping       ShippingSettings → ShippingSettings
 *   PUT {baseUrl}/settings/store/taxes          TaxSettings → TaxSettings
 *   PUT {baseUrl}/settings/store/payments       PaymentSettings → PaymentSettings
 *   PUT {baseUrl}/settings/store/checkout       CheckoutSettings → CheckoutSettings
 * The server must apply the same role rules as the UI (see core/auth/permissions.ts).
 */
@Injectable()
export class HttpStoreSettingsApi extends StoreSettingsApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/settings/store`;

  get(): Observable<StoreSettings> {
    return this.http.get<StoreSettings>(this.url);
  }
  updateDetails(details: StoreDetails): Observable<StoreDetails> {
    return this.http.put<StoreDetails>(`${this.url}/details`, details);
  }
  updateShipping(shipping: ShippingSettings): Observable<ShippingSettings> {
    return this.http.put<ShippingSettings>(`${this.url}/shipping`, shipping);
  }
  updateTaxes(taxes: TaxSettings): Observable<TaxSettings> {
    return this.http.put<TaxSettings>(`${this.url}/taxes`, taxes);
  }
  updatePayments(payments: PaymentSettings): Observable<PaymentSettings> {
    return this.http.put<PaymentSettings>(`${this.url}/payments`, payments);
  }
  updateCheckout(checkout: CheckoutSettings): Observable<CheckoutSettings> {
    return this.http.put<CheckoutSettings>(`${this.url}/checkout`, checkout);
  }
}
