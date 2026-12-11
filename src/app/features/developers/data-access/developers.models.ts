export type ApiKeyAccess = 'read' | 'write';

export interface ApiKey {
  id: string;
  name: string;
  /** First 12 characters of the secret (e.g. 'pk_live_3fA9'): the UI shows 'pk_live_3fA9••••'. The full secret is never stored. */
  prefix: string;
  access: ApiKeyAccess;
  createdAt: string;
  /** Name of the member who created it. */
  createdBy: string;
  /** ISO date; null if the key has never been used. */
  lastUsedAt: string | null;
  /** ISO date; null = never expires. A date in the past = expired key (the UI shows "Expired"). */
  expiresAt: string | null;
}

export type WebhookEvent =
  | 'order.created'
  | 'order.paid'
  | 'order.shipped'
  | 'order.refunded'
  | 'order.cancelled'
  | 'product.created'
  | 'product.updated'
  | 'inventory.low_stock'
  | 'customer.created';

export interface WebhookEventInfo {
  value: WebhookEvent;
  group: 'Orders' | 'Products' | 'Inventory' | 'Customers';
  description: string;
}

/** Available events with a short description, used by the dialog checkboxes. */
export const WEBHOOK_EVENTS: readonly WebhookEventInfo[] = [
  { value: 'order.created', group: 'Orders', description: 'A customer places an order.' },
  { value: 'order.paid', group: 'Orders', description: 'The payment for an order is captured.' },
  { value: 'order.shipped', group: 'Orders', description: 'An order is marked as shipped.' },
  { value: 'order.refunded', group: 'Orders', description: 'An order is refunded, fully or partly.' },
  { value: 'order.cancelled', group: 'Orders', description: 'An order is cancelled.' },
  { value: 'product.created', group: 'Products', description: 'A product is added to the catalog.' },
  { value: 'product.updated', group: 'Products', description: 'A product, its price or its variants change.' },
  { value: 'inventory.low_stock', group: 'Inventory', description: 'A variant falls below its low-stock threshold.' },
  { value: 'customer.created', group: 'Customers', description: 'A customer signs up or places a first order.' },
];

export interface WebhookDelivery {
  id: string;
  event: WebhookEvent;
  status: 'succeeded' | 'failed';
  statusCode: number;
  durationMs: number;
  at: string;
}

export interface Webhook {
  id: string;
  url: string;
  description: string;
  events: WebhookEvent[];
  enabled: boolean;
  createdAt: string;
  lastDelivery: WebhookDelivery | null;
}

export interface Developers {
  keys: ApiKey[];
  webhooks: Webhook[];
}

export interface CreateApiKeyRequest {
  name: string;
  access: ApiKeyAccess;
  /** null = never expires. */
  expiresInDays: 30 | 90 | 365 | null;
}

/** `secret` is returned only on creation: it cannot be read afterwards. */
export interface CreatedApiKey {
  developers: Developers;
  secret: string;
}

export interface WebhookRequest {
  url: string;
  description: string;
  events: WebhookEvent[];
}

export type UpdateWebhookRequest = Partial<WebhookRequest> & { enabled?: boolean };
