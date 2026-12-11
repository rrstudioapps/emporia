import { Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** Switches the whole app to another role from the account menu (mock API only). */
async function previewAs(page: Page, role: 'Owner' | 'Admin' | 'Staff' | 'Viewer'): Promise<void> {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitemradio', { name: new RegExp(`^${role}`) }).click();
  await page.keyboard.press('Escape');
}

test.describe('store settings', () => {
  test.beforeEach(async ({ signedIn: page }) => {
    await page.goto('/settings/store');
    await expect(page.getByLabel('Store name')).toBeVisible();
  });

  test('is a settings tab with five cards and the currency fixed to EUR', async ({ signedIn: page }) => {
    await expect(page).toHaveURL(/\/settings\/store$/);
    for (const t of ['Store details', 'Shipping', 'Taxes', 'Payments', 'Checkout'])
      await expect(page.getByRole('heading', { name: t, exact: true })).toBeVisible();
    await expect(page.getByLabel('Currency')).toHaveAttribute('readonly', '');
    await expect(page.getByLabel('Currency')).toHaveValue(/EUR/);
    await expect(page.getByText('Low-stock threshold')).toHaveCount(0);
  });

  test('saves the store details, validating first, and keeps them after a reload', async ({ signedIn: page }) => {
    const save = page.getByRole('button', { name: 'Save details' });
    await expect(save).toBeDisabled();
    await page.getByLabel('Store name').fill('');
    await page.getByLabel('Contact email').fill('nope');
    await page.getByLabel('Contact email').blur();
    await expect(page.getByText('Enter a valid email address')).toBeVisible();
    await page.getByLabel('Store name').fill('Corner Shop');
    await page.getByLabel('Contact email').fill('shop@corner.test');
    await page.getByLabel('Order number prefix').fill('CS-');
    await expect(page.getByText('Orders are numbered CS-1001')).toBeVisible();
    await save.click();
    await expect(page.getByText('Store details saved.')).toBeVisible();
    await expect(save).toBeDisabled();
    await page.reload();
    await expect(page.getByLabel('Store name')).toHaveValue('Corner Shop');
    await expect(page.getByLabel('Order number prefix')).toHaveValue('CS-');
  });

  test('adds a shipping zone with a rate and saves it', async ({ signedIn: page }) => {
    await page.getByRole('button', { name: 'Add zone' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Zone name').fill('Switzerland');
    await dialog.getByRole('checkbox', { name: /Switzerland/ }).check();
    await dialog.getByRole('button', { name: 'Add zone' }).click();
    await expect(dialog.getByRole('heading', { name: 'Add rate' })).toBeVisible();
    await dialog.getByLabel('Rate name').fill('Standard');
    await dialog.getByLabel('Price (EUR)').fill('9.90');
    await dialog.getByLabel('Free over (EUR, optional)').fill('150');
    await dialog.getByRole('button', { name: 'Add rate' }).click();
    await expect(dialog).toBeHidden();
    const zone = page.getByRole('listitem', { name: 'Zone Switzerland' });
    await expect(zone).toContainText('€9.90');
    await expect(zone).toContainText('Free over €150.00');
    await page.getByRole('button', { name: 'Save shipping' }).click();
    await expect(page.getByText('Shipping settings saved.')).toBeVisible();
    await page.reload();
    await expect(page.getByRole('listitem', { name: 'Zone Switzerland' })).toBeVisible();

    await page.getByRole('button', { name: 'Edit rate Standard in Switzerland' }).click();
    await page.getByRole('dialog').getByLabel('Price (EUR)').fill('11');
    await page.getByRole('dialog').getByRole('button', { name: 'Save rate' }).click();
    await page.getByRole('button', { name: 'Delete zone Italy' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete zone' }).click();
    await expect(page.getByRole('listitem', { name: 'Zone Italy' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Save shipping' }).click();
    await expect(page.getByText('Shipping settings saved.')).toBeVisible();
    await expect(page.getByRole('listitem', { name: 'Zone Switzerland' })).toContainText('€11.00');
  });

  test('edits tax rates, payments and checkout', async ({ signedIn: page }) => {
    await expect(page.getByRole('textbox', { name: 'Italy' })).toHaveValue('22');
    await expect(page.getByText("The totals of orders already placed don't change.")).toBeVisible();
    await page.getByRole('textbox', { name: 'Italy' }).fill('24');
    await page.getByRole('textbox', { name: 'Germany' }).fill('x');
    await expect(page.getByText(/Germany: enter a rate from 0 to 40%/)).toBeVisible();
    await page.getByRole('textbox', { name: 'Germany' }).fill('19.5');
    await page.getByRole('button', { name: 'Save taxes' }).click();
    await expect(page.getByText('Tax settings saved.')).toBeVisible();

    for (const m of ['Card', 'PayPal', 'Bank transfer']) await page.getByRole('checkbox', { name: new RegExp(`^${m}`) }).uncheck();
    await expect(page.getByLabel('Bank transfer instructions')).toHaveCount(0);
    await expect(page.getByText('Turn on at least one payment method.')).toBeVisible();
    await page.getByRole('checkbox', { name: /^Cash on delivery/ }).check();
    await page.getByRole('button', { name: 'Save payments' }).click();
    await expect(page.getByText('Payment methods saved.')).toBeVisible();

    await page.getByLabel('Customer accounts').selectOption('required');
    await page.getByRole('checkbox', { name: /^Order notes/ }).uncheck();
    await page.getByRole('button', { name: 'Save checkout' }).click();
    await expect(page.getByText('Checkout settings saved.')).toBeVisible();
    await page.reload();
    await expect(page.getByRole('textbox', { name: 'Italy' })).toHaveValue('24');
    await expect(page.getByLabel('Customer accounts')).toHaveValue('required');
    await expect(page.getByRole('checkbox', { name: /^Card/ })).not.toBeChecked();
  });

  for (const role of ['Admin', 'Staff', 'Viewer'] as const) {
    test(`${role} sees the tab read-only`, async ({ signedIn: page }) => {
      await previewAs(page, role);
      await expect(page.getByText('Only the Owner can change store settings.')).toBeVisible();
      await expect(page.getByLabel('Store name')).toBeDisabled();
      await expect(page.getByRole('button', { name: /^Save / })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Add zone' })).toHaveCount(0);
      await expect(page.getByRole('textbox', { name: 'Italy' })).toBeDisabled();
    });
  }

  test('the owner has the editing controls', async ({ signedIn: page }) => {
    await expect(page.getByText('Only the Owner can change store settings.')).toHaveCount(0);
    await expect(page.getByLabel('Store name')).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Add zone' })).toBeVisible();
  });

  test('has no horizontal scroll on phones', async ({ signedIn: page, isMobile }) => {
    test.skip(!isMobile, 'Phone layout only');
    const width = page.viewportSize()!.width;
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole('button', { name: 'Add zone' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
});
