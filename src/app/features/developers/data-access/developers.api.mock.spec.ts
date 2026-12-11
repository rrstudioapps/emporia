import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { useInstantMocks } from '../../../../testing/mock-latency';
import { TEST_USER, signInForTest } from '../../../../testing/session';
import { AccessService } from '../../../core/auth/access.service';
import { storage } from '../../../core/storage/local-storage';
import { MockDevelopersApi } from './developers.api.mock';
import { WEBHOOK_EVENTS } from './developers.models';

/** Resolves to the HTTP-like status of a failed call, or 0 when it succeeded. */
const status = (call: Promise<unknown>) =>
  call.then(
    () => 0,
    (e: { status: number }) => e.status,
  );

const CRM = 'whk_crm';
const SLACK = 'whk_slack';

describe('MockDevelopersApi', () => {
  useInstantMocks();
  let api: MockDevelopersApi;
  let access: AccessService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [MockDevelopersApi, signInForTest('owner')] });
    api = TestBed.inject(MockDevelopersApi);
    access = TestBed.inject(AccessService);
  });

  afterEach(() => localStorage.clear());

  const get = () => firstValueFrom(api.get());
  const createKey = (name: string, expiresInDays: 30 | 90 | 365 | null = null) =>
    firstValueFrom(api.createKey({ name, access: 'read', expiresInDays }));
  const addHook = (url: string, events = ['order.paid']) =>
    firstValueFrom(api.createWebhook({ url, description: '', events: events as never }));

  describe('seed', () => {
    it('has three keys, one expired and one never used', async () => {
      const { keys } = await get();
      expect(keys.map((k) => k.name)).toEqual(['Production backend', 'Looker Studio export', 'Staging']);
      expect(keys[0]).toMatchObject({ access: 'write', createdBy: TEST_USER.name, expiresAt: null });
      expect(keys[1]).toMatchObject({ access: 'read' });
      expect(new Date(keys[1].expiresAt!).getTime()).toBeGreaterThan(Date.now());
      expect(keys[2].lastUsedAt).toBeNull();
      expect(new Date(keys[2].expiresAt!).getTime()).toBeLessThan(Date.now());
    });

    it('has two endpoints with their last delivery', async () => {
      const { webhooks } = await get();
      expect(webhooks.map((w) => w.url)).toEqual([
        'https://api.acme-crm.example/hooks/emporia',
        'https://hooks.slack.example/services/T0/B0/orders',
      ]);
      expect(webhooks[0].lastDelivery).toMatchObject({ status: 'succeeded', statusCode: 200 });
      expect(webhooks[1].lastDelivery).toMatchObject({ status: 'failed', statusCode: 500 });
      expect(webhooks.every((w) => w.enabled)).toBe(true);
    });

    it('keeps about six deliveries per endpoint, newest first', async () => {
      const list = await firstValueFrom(api.deliveries(SLACK));
      expect(list).toHaveLength(6);
      const times = list.map((d) => new Date(d.at).getTime());
      expect(times).toEqual([...times].sort((a, b) => b - a));
      expect(list.filter((d) => d.status === 'failed').length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('API keys', () => {
    it('returns the secret only on creation and stores just the prefix', async () => {
      const { developers, secret } = await createKey('CI pipeline', 90);
      expect(secret).toMatch(/^pk_live_[0-9A-Za-z]{32}$/);
      const key = developers.keys.find((k) => k.name === 'CI pipeline')!;
      expect(key).toMatchObject({ access: 'read', prefix: secret.slice(0, 12), createdBy: TEST_USER.name, lastUsedAt: null });
      expect(new Date(key.expiresAt!).getTime()).toBeGreaterThan(Date.now() + 89 * 86_400_000);
      // The full secret is nowhere to be found afterwards.
      expect(JSON.stringify(await get())).not.toContain(secret);
      expect(localStorage.getItem('emporia.mock.developers')).not.toContain(secret);
    });

    it('generates a different secret every time', async () => {
      const a = (await createKey('One')).secret;
      const b = (await createKey('Two')).secret;
      expect(a).not.toBe(b);
    });

    it('rejects an empty or too long name (422)', async () => {
      expect(await status(createKey('   '))).toBe(422);
      expect(await status(createKey('x'.repeat(41)))).toBe(422);
      expect(await status(createKey('x'.repeat(40)))).toBe(0);
    });

    it('rejects a duplicate name, ignoring case (409)', async () => {
      expect(await status(createKey('production BACKEND'))).toBe(409);
    });

    it('allows up to 10 keys (422)', async () => {
      for (let i = 0; i < 7; i++) await createKey(`Key ${i}`);
      expect((await get()).keys).toHaveLength(10);
      expect(await status(createKey('One too many'))).toBe(422);
    });

    it('revokes a key and answers 404 for unknown ids', async () => {
      const { keys } = await firstValueFrom(api.revokeKey('key_staging'));
      expect(keys.map((k) => k.id)).toEqual(['key_prod', 'key_looker']);
      expect(await status(firstValueFrom(api.revokeKey('key_nobody')))).toBe(404);
    });
  });

  describe('webhooks', () => {
    it('adds an enabled endpoint without deliveries', async () => {
      const { webhooks } = await firstValueFrom(
        api.createWebhook({ url: ' https://new.example/hook ', description: ' Orders ', events: ['order.paid'] }),
      );
      expect(webhooks.at(-1)).toMatchObject({
        url: 'https://new.example/hook',
        description: 'Orders',
        events: ['order.paid'],
        enabled: true,
        lastDelivery: null,
      });
    });

    it('requires an https URL (422)', async () => {
      for (const url of ['http://new.example/hook', 'not a url', '', 'ftp://new.example'])
        expect(await status(addHook(url))).toBe(422);
    });

    it('requires at least one event (422)', async () => {
      expect(await status(addHook('https://new.example/hook', []))).toBe(422);
    });

    it('refuses a duplicate URL (409), also when editing', async () => {
      expect(await status(addHook('https://api.acme-crm.example/hooks/emporia'))).toBe(409);
      expect(
        await status(firstValueFrom(api.updateWebhook(SLACK, { url: 'https://api.acme-crm.example/hooks/emporia' }))),
      ).toBe(409);
      // Keeping its own URL is fine.
      expect(
        await status(firstValueFrom(api.updateWebhook(SLACK, { url: 'https://hooks.slack.example/services/T0/B0/orders' }))),
      ).toBe(0);
    });

    it('allows up to 5 endpoints (422)', async () => {
      for (let i = 0; i < 3; i++) await addHook(`https://n${i}.example/hook`);
      expect((await get()).webhooks).toHaveLength(5);
      expect(await status(addHook('https://n9.example/hook'))).toBe(422);
    });

    it('updates fields and the enabled flag', async () => {
      const { webhooks } = await firstValueFrom(
        api.updateWebhook(CRM, { enabled: false, description: 'CRM', events: [...WEBHOOK_EVENTS.map((e) => e.value)] }),
      );
      expect(webhooks[0]).toMatchObject({ enabled: false, description: 'CRM' });
      expect(webhooks[0].events).toHaveLength(9);
      expect(await status(firstValueFrom(api.updateWebhook(CRM, { events: [] })))).toBe(422);
      expect(await status(firstValueFrom(api.updateWebhook(CRM, { url: 'http://x.example' })))).toBe(422);
    });

    it('deletes an endpoint with its deliveries', async () => {
      const { webhooks } = await firstValueFrom(api.deleteWebhook(SLACK));
      expect(webhooks.map((w) => w.id)).toEqual([CRM]);
      expect(await status(firstValueFrom(api.deliveries(SLACK)))).toBe(404);
    });

    it('answers 404 for unknown endpoints and deliveries', async () => {
      expect(await status(firstValueFrom(api.updateWebhook('whk_x', { enabled: false })))).toBe(404);
      expect(await status(firstValueFrom(api.deleteWebhook('whk_x')))).toBe(404);
      expect(await status(firstValueFrom(api.testWebhook('whk_x')))).toBe(404);
      expect(await status(firstValueFrom(api.deliveries('whk_x')))).toBe(404);
      expect(await status(firstValueFrom(api.redeliver('whk_x', 'dlv_x')))).toBe(404);
      expect(await status(firstValueFrom(api.redeliver(CRM, 'dlv_x')))).toBe(404);
    });
  });

  describe('deliveries', () => {
    it('a test event succeeds on an enabled endpoint and becomes its last delivery', async () => {
      const sent = await firstValueFrom(api.testWebhook(SLACK));
      expect(sent).toMatchObject({ event: 'customer.created', status: 'succeeded', statusCode: 200 });
      expect((await firstValueFrom(api.deliveries(SLACK)))[0].id).toBe(sent.id);
      expect((await get()).webhooks[1].lastDelivery?.id).toBe(sent.id);
    });

    it('a test event on a disabled endpoint is refused (422)', async () => {
      await firstValueFrom(api.updateWebhook(CRM, { enabled: false }));
      const err = await firstValueFrom(api.testWebhook(CRM)).catch((e: Error) => e);
      expect(err).toMatchObject({ status: 422, message: 'Enable the endpoint before sending a test event.' });
    });

    it('redelivering a failed delivery sends a new one for the same event', async () => {
      const failed = (await firstValueFrom(api.deliveries(SLACK)))[0];
      expect(failed.status).toBe('failed');
      const again = await firstValueFrom(api.redeliver(SLACK, failed.id));
      expect(again).toMatchObject({ event: failed.event, status: 'succeeded' });
      expect(again.id).not.toBe(failed.id);
      expect(await firstValueFrom(api.deliveries(SLACK))).toHaveLength(7);
    });

    it('keeps at most 20 deliveries', async () => {
      for (let i = 0; i < 25; i++) await firstValueFrom(api.testWebhook(CRM));
      expect(await firstValueFrom(api.deliveries(CRM))).toHaveLength(20);
    });
  });

  describe('permissions', () => {
    it.each(['staff', 'viewer'] as const)('a %s gets 403 on every change but can still read', async (role) => {
      access.setPreview(role);
      const before = await get();
      expect(await status(createKey('Nope'))).toBe(403);
      expect(await status(firstValueFrom(api.revokeKey('key_prod')))).toBe(403);
      expect(await status(addHook('https://new.example/hook'))).toBe(403);
      expect(await status(firstValueFrom(api.updateWebhook(CRM, { enabled: false })))).toBe(403);
      expect(await status(firstValueFrom(api.deleteWebhook(CRM)))).toBe(403);
      expect(await status(firstValueFrom(api.testWebhook(CRM)))).toBe(403);
      expect(await status(firstValueFrom(api.redeliver(SLACK, 'dlv_slk_1')))).toBe(403);
      expect(await status(firstValueFrom(api.deliveries(SLACK)))).toBe(0);
      const after = await get();
      expect(after.keys.map((k) => k.id)).toEqual(before.keys.map((k) => k.id));
      expect(after.webhooks.map((w) => w.id)).toEqual(before.webhooks.map((w) => w.id));
      expect(storage.get<unknown>('mock.developers', null)).toBeNull();
    });

    it('an admin can manage keys and webhooks', async () => {
      access.setPreview('admin');
      expect(await status(createKey('Admin key'))).toBe(0);
      expect(await status(firstValueFrom(api.testWebhook(CRM)))).toBe(0);
    });
  });
});
