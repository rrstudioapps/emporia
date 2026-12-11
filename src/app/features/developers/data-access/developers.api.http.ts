import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../../../core/api/api.config';
import { DevelopersApi } from './developers.api';
import {
  CreateApiKeyRequest,
  CreatedApiKey,
  Developers,
  UpdateWebhookRequest,
  WebhookDelivery,
  WebhookRequest,
} from './developers.models';

/**
 * Expects:
 *   GET    {baseUrl}/developers                                          -> Developers
 *   POST   {baseUrl}/developers/keys                  CreateApiKeyRequest -> CreatedApiKey (secret only here)
 *   DELETE {baseUrl}/developers/keys/:id                                 -> Developers
 *   POST   {baseUrl}/developers/webhooks              WebhookRequest      -> Developers
 *   PATCH  {baseUrl}/developers/webhooks/:id          UpdateWebhookRequest -> Developers
 *   DELETE {baseUrl}/developers/webhooks/:id                             -> Developers
 *   POST   {baseUrl}/developers/webhooks/:id/test                        -> WebhookDelivery
 *   GET    {baseUrl}/developers/webhooks/:id/deliveries                  -> WebhookDelivery[] (newest first, max 20)
 *   POST   {baseUrl}/developers/webhooks/:id/deliveries/:deliveryId/redeliver -> WebhookDelivery
 * The server must enforce the same role rules as the UI (see core/auth/permissions.ts).
 */
@Injectable()
export class HttpDevelopersApi extends DevelopersApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  private url(path: string): string {
    return `${this.baseUrl}/developers${path}`;
  }

  get(): Observable<Developers> {
    return this.http.get<Developers>(this.url(''));
  }

  createKey(request: CreateApiKeyRequest): Observable<CreatedApiKey> {
    return this.http.post<CreatedApiKey>(this.url('/keys'), request);
  }

  revokeKey(id: string): Observable<Developers> {
    return this.http.delete<Developers>(this.url(`/keys/${encodeURIComponent(id)}`));
  }

  createWebhook(request: WebhookRequest): Observable<Developers> {
    return this.http.post<Developers>(this.url('/webhooks'), request);
  }

  updateWebhook(id: string, changes: UpdateWebhookRequest): Observable<Developers> {
    return this.http.patch<Developers>(this.url(`/webhooks/${encodeURIComponent(id)}`), changes);
  }

  deleteWebhook(id: string): Observable<Developers> {
    return this.http.delete<Developers>(this.url(`/webhooks/${encodeURIComponent(id)}`));
  }

  testWebhook(id: string): Observable<WebhookDelivery> {
    return this.http.post<WebhookDelivery>(this.url(`/webhooks/${encodeURIComponent(id)}/test`), {});
  }

  deliveries(id: string): Observable<WebhookDelivery[]> {
    return this.http.get<WebhookDelivery[]>(this.url(`/webhooks/${encodeURIComponent(id)}/deliveries`));
  }

  redeliver(id: string, deliveryId: string): Observable<WebhookDelivery> {
    return this.http.post<WebhookDelivery>(
      this.url(`/webhooks/${encodeURIComponent(id)}/deliveries/${encodeURIComponent(deliveryId)}/redeliver`),
      {},
    );
  }
}
