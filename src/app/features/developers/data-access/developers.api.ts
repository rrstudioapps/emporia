import { Observable } from 'rxjs';
import {
  CreateApiKeyRequest,
  CreatedApiKey,
  Developers,
  UpdateWebhookRequest,
  WebhookDelivery,
  WebhookRequest,
} from './developers.models';

/**
 * Contract for API keys and webhook endpoints. Every change returns the whole set, so the page
 * stays in sync with one response; only `createKey` also returns the secret, once.
 * Errors the UI expects: 403 (role not allowed), 404 (item gone), 409 (duplicate name or URL),
 * 422 (rule broken: invalid value, limit reached, test on a disabled endpoint).
 */
export abstract class DevelopersApi {
  abstract get(): Observable<Developers>;
  abstract createKey(request: CreateApiKeyRequest): Observable<CreatedApiKey>;
  abstract revokeKey(id: string): Observable<Developers>;
  abstract createWebhook(request: WebhookRequest): Observable<Developers>;
  abstract updateWebhook(id: string, changes: UpdateWebhookRequest): Observable<Developers>;
  abstract deleteWebhook(id: string): Observable<Developers>;
  abstract testWebhook(id: string): Observable<WebhookDelivery>;
  abstract deliveries(id: string): Observable<WebhookDelivery[]>;
  abstract redeliver(id: string, deliveryId: string): Observable<WebhookDelivery>;
}
