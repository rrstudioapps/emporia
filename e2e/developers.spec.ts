import { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const CRM = 'https://api.acme-crm.example/hooks/emporia';
const SLACK = 'https://hooks.slack.example/services/T0/B0/orders';

/** Switches the whole app to another role from the account menu (mock API only). */
async function previewAs(page: Page, role: 'Owner' | 'Admin' | 'Member' | 'Viewer'): Promise<void> {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitemradio', { name: new RegExp(`^${role}`) }).click();
}

const keys = (page: Page, isMobile: boolean) =>
  isMobile ? page.getByRole('list', { name: 'API keys' }).getByRole('listitem') : page.locator('tbody tr');

/** The visible layout of the keys: card list on phones, table on desktop. */
const keyArea = (page: Page, isMobile: boolean) =>
  isMobile ? page.getByRole('list', { name: 'API keys' }) : page.locator('table');

const endpoints = (page: Page) => page.getByRole('list', { name: 'Webhook endpoints' }).getByRole('listitem');

test.describe('developers', () => {
  test.beforeEach(async ({ signedIn: page }) => {
    await page.goto('/settings/developers');
    await expect(page.getByRole('heading', { name: 'API keys' })).toBeVisible();
  });

  test('lists keys (one expired) and endpoints', async ({ signedIn: page, isMobile }) => {
    await expect(keys(page, isMobile)).toHaveCount(3);
    await expect(keyArea(page, isMobile).getByText('Expired')).toBeVisible();
    await expect(keyArea(page, isMobile).getByText('pk_live_3fA9••••')).toBeVisible();
    await expect(endpoints(page)).toHaveCount(2);
    await expect(endpoints(page).first()).toContainText(CRM);
    await expect(endpoints(page).nth(1)).toContainText('500');
  });

  test('creates a key: the secret is shown once and can be copied', async ({ signedIn: page, isMobile }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: 'Create API key' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name', { exact: true }).fill('CI pipeline');
    await dialog.getByLabel('Read & write').check();
    await dialog.getByLabel('Expiration').selectOption('30');
    await dialog.getByRole('button', { name: 'Create key' }).click();

    await expect(dialog.getByText("You won't be able to see it again.")).toBeVisible();
    const secret = dialog.getByRole('textbox', { name: 'Secret key' });
    await expect(secret).toHaveValue(/^pk_live_[0-9A-Za-z]{32}$/);
    const value = await secret.inputValue();
    await dialog.getByRole('button', { name: 'Copy' }).click();
    await expect(page.getByText('API key copied.')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(value);

    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(dialog).toBeHidden();
    await expect(keys(page, isMobile)).toHaveCount(4);
    await expect(keyArea(page, isMobile).getByText(`${value.slice(0, 12)}••••`)).toBeVisible();
    await expect(page.getByText(value)).toHaveCount(0);
    // The secret is gone for good, also after a reload.
    await page.reload();
    await expect(keys(page, isMobile)).toHaveCount(4);
    await expect(page.getByText(value)).toHaveCount(0);
  });

  test('refuses a duplicate key name', async ({ signedIn: page }) => {
    await page.getByRole('button', { name: 'Create API key' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name', { exact: true }).fill('Staging');
    await dialog.getByRole('button', { name: 'Create key' }).click();
    await expect(dialog.getByText('A key with this name already exists.')).toBeVisible();
  });

  test('revokes a key after confirmation', async ({ signedIn: page, isMobile }) => {
    await page.getByRole('button', { name: 'Revoke Staging' }).click();
    await expect(page.getByText('Apps using this key will stop working immediately.')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Revoke key' }).click();
    await expect(page.getByText('API key "Staging" revoked.')).toBeVisible();
    await expect(keys(page, isMobile)).toHaveCount(2);
    await expect(keyArea(page, isMobile).getByText('Expired')).toHaveCount(0);
  });

  test('adds an endpoint: http:// is refused, https:// accepted', async ({ signedIn: page }) => {
    await page.getByRole('button', { name: 'Add endpoint' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Endpoint URL').fill('http://new.example/hook');
    await dialog.getByRole('checkbox', { name: /customer\.created/ }).check();
    await dialog.getByRole('button', { name: 'Add endpoint' }).click();
    await expect(dialog.getByText('Use an https:// URL.')).toBeVisible();

    await dialog.getByLabel('Endpoint URL').fill('https://new.example/hook');
    await dialog.getByRole('button', { name: 'Add endpoint' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Endpoint added.')).toBeVisible();
    await expect(endpoints(page)).toHaveCount(3);
    await expect(endpoints(page).last()).toContainText('1 event');
  });

  test('asks for at least one event', async ({ signedIn: page }) => {
    await page.getByRole('button', { name: 'Add endpoint' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Endpoint URL').fill('https://new.example/hook');
    await dialog.getByRole('button', { name: 'Add endpoint' }).click();
    await expect(dialog.getByText('Choose at least one event.')).toBeVisible();
    await dialog.getByLabel('Select all').check();
    await dialog.getByRole('button', { name: 'Add endpoint' }).click();
    await expect(endpoints(page)).toHaveCount(3);
    await expect(endpoints(page).last()).toContainText('9 events');
  });

  test('disables an endpoint, then a test event is refused', async ({ signedIn: page }) => {
    await page.getByRole('switch', { name: `Enable ${CRM}` }).uncheck();
    await expect(endpoints(page).first().getByText('Disabled')).toBeVisible();
    await page.getByRole('button', { name: `Send test event to ${CRM}` }).click();
    await expect(page.getByText('Enable the endpoint before sending a test event.')).toBeVisible();
  });

  test('sends a test event and updates the last delivery', async ({ signedIn: page }) => {
    await page.getByRole('button', { name: `Send test event to ${SLACK}` }).click();
    await expect(page.getByText('Test event sent: 200 OK.')).toBeVisible();
    await expect(endpoints(page).nth(1)).not.toContainText('500');
  });

  test('edits and deletes an endpoint', async ({ signedIn: page }) => {
    await page.getByRole('button', { name: `Edit ${SLACK}` }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Endpoint URL')).toHaveValue(SLACK);
    await dialog.getByLabel('Description').fill('Finance alerts');
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Endpoint updated.')).toBeVisible();
    await expect(endpoints(page).nth(1)).toContainText('Finance alerts');

    await page.getByRole('button', { name: `Delete ${SLACK}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete endpoint' }).click();
    await expect(page.getByText('Endpoint deleted.')).toBeVisible();
    await expect(endpoints(page)).toHaveCount(1);
  });

  test('the deliveries panel shows failures and redelivers', async ({ signedIn: page }) => {
    await page.getByRole('button', { name: `Deliveries of ${SLACK}` }).click();
    const dialog = page.getByRole('dialog');
    const rows = dialog.getByRole('list', { name: 'Deliveries' }).getByRole('listitem');
    await expect(rows).toHaveCount(6);
    await expect(dialog.getByText('500 Failed').first()).toBeVisible();
    await dialog.getByRole('button', { name: /^Redeliver order\.cancelled from/ }).first().click();
    await expect(page.getByText('Delivery resent.')).toBeVisible();
    await expect(rows).toHaveCount(7);
    await expect(rows.first()).toContainText('just now');
    await dialog.getByRole('button', { name: 'Close', exact: true }).last().click();
    await expect(dialog).toBeHidden();
    await expect(endpoints(page).nth(1)).not.toContainText('500');
  });
});

test.describe('developers as a Viewer', () => {
  test('is read-only', async ({ signedIn: page, isMobile }) => {
    await page.goto('/settings/developers');
    await previewAs(page, 'Viewer');
    await expect(page.getByText('Only Owners and Admins can manage API keys and webhooks.')).toBeVisible();
    await expect(keys(page, isMobile)).toHaveCount(3);
    await expect(endpoints(page)).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Create API key' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add endpoint' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Revoke / })).toHaveCount(0);
    await expect(page.getByRole('switch')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^(Send test|Edit|Delete) / })).toHaveCount(0);

    // The history is readable, but nothing can be resent.
    await page.getByRole('button', { name: `Deliveries of ${SLACK}` }).click();
    await expect(page.getByRole('dialog').getByRole('listitem')).toHaveCount(6);
    await expect(page.getByRole('button', { name: /^Redeliver / })).toHaveCount(0);
  });
});
