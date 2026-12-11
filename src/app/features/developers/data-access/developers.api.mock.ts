import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AccessService } from '../../../core/auth/access.service';
import { AuthService } from '../../../core/auth/auth.service';
import { mockForbidden } from '../../../core/mock/mock-access';
import { mockError, mockResponse } from '../../../core/mock/mock-response';
import { storage } from '../../../core/storage/local-storage';
import { DevelopersApi } from './developers.api';
import {
  ApiKey,
  CreateApiKeyRequest,
  CreatedApiKey,
  Developers,
  UpdateWebhookRequest,
  Webhook,
  WebhookDelivery,
  WebhookEvent,
  WebhookRequest,
} from './developers.models';

const KEY = 'mock.developers';
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 3_600_000;
const MAX_KEYS = 10;
const MAX_WEBHOOKS = 5;
const MAX_DELIVERIES = 20;
const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

/** Stored webhook: deliveries are kept separately, `lastDelivery` is derived from them. */
type StoredWebhook = Omit<Webhook, 'lastDelivery'>;

interface Stored {
  keys: ApiKey[];
  webhooks: StoredWebhook[];
  /** Deliveries per endpoint, newest first, max 20. */
  deliveries: Record<string, WebhookDelivery[]>;
}

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const inMs = (ms: number) => new Date(Date.now() + ms).toISOString();

const delivery = (id: string, event: WebhookEvent, statusCode: number, durationMs: number, at: string): WebhookDelivery => ({
  id,
  event,
  status: statusCode >= 200 && statusCode < 300 ? 'succeeded' : 'failed',
  statusCode,
  durationMs,
  at,
});

function seed(owner: string): Stored {
  return {
    keys: [
      { id: 'key_prod', name: 'Production backend', prefix: 'pk_live_3fA9', access: 'write', createdAt: ago(200 * DAY), createdBy: owner, lastUsedAt: ago(2 * HOUR), expiresAt: null },
      { id: 'key_looker', name: 'Looker Studio export', prefix: 'pk_live_Qm7x', access: 'read', createdAt: ago(40 * DAY), createdBy: 'Priya Raman', lastUsedAt: ago(3 * DAY), expiresAt: inMs(60 * DAY) },
      { id: 'key_staging', name: 'Staging', prefix: 'pk_live_Zt2K', access: 'write', createdAt: ago(120 * DAY), createdBy: 'Daniel Okafor', lastUsedAt: null, expiresAt: ago(5 * DAY) },
    ],
    webhooks: [
      {
        id: 'whk_crm',
        url: 'https://api.acme-crm.example/hooks/emporia',
        description: 'Sync customers and new orders to the CRM',
        events: ['customer.created', 'order.created', 'order.paid', 'order.refunded'],
        enabled: true,
        createdAt: ago(150 * DAY),
      },
      {
        id: 'whk_slack',
        url: 'https://hooks.slack.example/services/T0/B0/orders',
        description: 'Order alerts in #fulfilment',
        events: ['order.shipped', 'order.cancelled', 'inventory.low_stock'],
        enabled: true,
        createdAt: ago(90 * DAY),
      },
    ],
    deliveries: {
      whk_crm: [
        delivery('dlv_crm_1', 'order.created', 200, 182, ago(2 * HOUR)),
        delivery('dlv_crm_2', 'order.paid', 200, 240, ago(5 * HOUR)),
        delivery('dlv_crm_3', 'customer.created', 200, 156, ago(9 * HOUR)),
        delivery('dlv_crm_4', 'order.created', 200, 310, ago(1 * DAY)),
        delivery('dlv_crm_5', 'order.created', 502, 1204, ago(2 * DAY)),
        delivery('dlv_crm_6', 'order.refunded', 200, 198, ago(3 * DAY)),
      ],
      whk_slack: [
        delivery('dlv_slk_1', 'order.cancelled', 500, 842, ago(1 * HOUR)),
        delivery('dlv_slk_2', 'order.cancelled', 500, 911, ago(1 * DAY + HOUR)),
        delivery('dlv_slk_3', 'order.shipped', 200, 133, ago(1 * DAY + 3 * HOUR)),
        delivery('dlv_slk_4', 'order.shipped', 200, 121, ago(2 * DAY)),
        delivery('dlv_slk_5', 'order.shipped', 200, 147, ago(4 * DAY)),
        delivery('dlv_slk_6', 'order.cancelled', 200, 129, ago(6 * DAY)),
      ],
    },
  };
}

/** Secret 'pk_live_' + 32 random base62 characters (unbiased sampling). */
function generateSecret(): string {
  let body = '';
  while (body.length < 32) {
    for (const b of crypto.getRandomValues(new Uint8Array(48))) {
      if (b < 248 && body.length < 32) body += BASE62[b % 62];
    }
  }
  return `pk_live_${body}`;
}

const randomId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Fake backend for API keys and webhooks, persisted in localStorage ('mock.developers').
 * It applies the rules a real server would: role permissions (403), duplicates (409),
 * limits and invalid values (422). The full secret of a key is returned once and never stored.
 */
@Injectable()
export class MockDevelopersApi extends DevelopersApi {
  private readonly auth = inject(AuthService);
  private readonly access = inject(AccessService);

  get(): Observable<Developers> {
    return mockResponse(() => this.snapshot());
  }

  createKey({ name, access, expiresInDays }: CreateApiKeyRequest): Observable<CreatedApiKey> {
    const denied = this.denied();
    if (denied) return denied;
    const clean = name.trim();
    if (!clean || clean.length > 40) return mockError('Give the key a name (up to 40 characters).', 422);
    const data = this.load();
    if (data.keys.some((k) => k.name.toLowerCase() === clean.toLowerCase())) {
      return mockError('A key with this name already exists.', 409);
    }
    if (data.keys.length >= MAX_KEYS) return mockError(`You can have up to ${MAX_KEYS} API keys. Revoke one first.`, 422);
    return mockResponse(() => {
      const secret = generateSecret();
      data.keys.push({
        id: randomId('key'),
        name: clean,
        prefix: secret.slice(0, 12),
        access,
        createdAt: new Date().toISOString(),
        createdBy: this.userName(),
        lastUsedAt: null,
        expiresAt: expiresInDays ? inMs(expiresInDays * DAY) : null,
      });
      this.save(data);
      return { developers: this.snapshot(), secret };
    });
  }

  revokeKey(id: string): Observable<Developers> {
    const denied = this.denied();
    if (denied) return denied;
    const data = this.load();
    if (!data.keys.some((k) => k.id === id)) return mockError('This API key no longer exists.', 404);
    return mockResponse(() => {
      this.save({ ...data, keys: data.keys.filter((k) => k.id !== id) });
      return this.snapshot();
    });
  }

  createWebhook(request: WebhookRequest): Observable<Developers> {
    const denied = this.denied();
    if (denied) return denied;
    const data = this.load();
    const invalid = this.validate(request, data);
    if (invalid) return invalid;
    if (data.webhooks.length >= MAX_WEBHOOKS) {
      return mockError(`You can have up to ${MAX_WEBHOOKS} endpoints. Delete one first.`, 422);
    }
    return mockResponse(() => {
      const id = randomId('whk');
      data.webhooks.push({
        id,
        url: request.url.trim(),
        description: request.description.trim(),
        events: [...request.events],
        enabled: true,
        createdAt: new Date().toISOString(),
      });
      data.deliveries[id] = [];
      this.save(data);
      return this.snapshot();
    });
  }

  updateWebhook(id: string, changes: UpdateWebhookRequest): Observable<Developers> {
    const denied = this.denied();
    if (denied) return denied;
    const data = this.load();
    const current = data.webhooks.find((w) => w.id === id);
    if (!current) return mockError('This endpoint no longer exists.', 404);
    const merged = {
      url: changes.url ?? current.url,
      description: changes.description ?? current.description,
      events: changes.events ?? current.events,
    };
    const invalid = this.validate(merged, data, id);
    if (invalid) return invalid;
    return mockResponse(() => {
      Object.assign(current, {
        url: merged.url.trim(),
        description: merged.description.trim(),
        events: [...merged.events],
        enabled: changes.enabled ?? current.enabled,
      });
      this.save(data);
      return this.snapshot();
    });
  }

  deleteWebhook(id: string): Observable<Developers> {
    const denied = this.denied();
    if (denied) return denied;
    const data = this.load();
    if (!data.webhooks.some((w) => w.id === id)) return mockError('This endpoint no longer exists.', 404);
    return mockResponse(() => {
      const { [id]: _removed, ...deliveries } = data.deliveries;
      this.save({ ...data, webhooks: data.webhooks.filter((w) => w.id !== id), deliveries });
      return this.snapshot();
    });
  }

  testWebhook(id: string): Observable<WebhookDelivery> {
    const denied = this.denied();
    if (denied) return denied;
    const data = this.load();
    const webhook = data.webhooks.find((w) => w.id === id);
    if (!webhook) return mockError('This endpoint no longer exists.', 404);
    if (!webhook.enabled) return mockError('Enable the endpoint before sending a test event.', 422);
    return mockResponse(() => this.record(data, id, 'customer.created'));
  }

  deliveries(id: string): Observable<WebhookDelivery[]> {
    const data = this.load();
    if (!data.webhooks.some((w) => w.id === id)) return mockError('This endpoint no longer exists.', 404);
    return mockResponse(() => [...(this.load().deliveries[id] ?? [])]);
  }

  redeliver(id: string, deliveryId: string): Observable<WebhookDelivery> {
    const denied = this.denied();
    if (denied) return denied;
    const data = this.load();
    if (!data.webhooks.some((w) => w.id === id)) return mockError('This endpoint no longer exists.', 404);
    const original = (data.deliveries[id] ?? []).find((d) => d.id === deliveryId);
    if (!original) return mockError('This delivery no longer exists.', 404);
    return mockResponse(() => this.record(data, id, original.event));
  }

  private denied() {
    return mockForbidden(this.access, 'developers.manage');
  }

  private userName(): string {
    return this.auth.user()?.name ?? 'Priya Raman';
  }

  private load(): Stored {
    return storage.get<Stored>(KEY, seed(this.userName()));
  }

  private save(data: Stored): void {
    storage.set(KEY, data);
  }

  /** Adds a successful delivery at the top of the history (max 20) and saves it. */
  private record(data: Stored, id: string, event: WebhookEvent): WebhookDelivery {
    const created = delivery(randomId('dlv'), event, 200, 90 + Math.round(Math.random() * 250), new Date().toISOString());
    data.deliveries[id] = [created, ...(data.deliveries[id] ?? [])].slice(0, MAX_DELIVERIES);
    this.save(data);
    return created;
  }

  /** Rules shared by creating and editing an endpoint; null if valid. */
  private validate(request: WebhookRequest, data: Stored, ignoreId?: string): Observable<never> | null {
    const url = request.url.trim();
    if (!isHttps(url)) return mockError('Use an https:// URL.', 422);
    if (!request.events.length) return mockError('Choose at least one event.', 422);
    if (data.webhooks.some((w) => w.id !== ignoreId && w.url.toLowerCase() === url.toLowerCase())) {
      return mockError('This endpoint is already registered.', 409);
    }
    return null;
  }

  private snapshot(): Developers {
    const data = this.load();
    return {
      keys: data.keys,
      webhooks: data.webhooks.map((w) => ({ ...w, lastDelivery: data.deliveries[w.id]?.[0] ?? null })),
    };
  }
}

function isHttps(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !!url.hostname;
  } catch {
    return false;
  }
}
