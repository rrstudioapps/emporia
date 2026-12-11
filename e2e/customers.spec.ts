import { Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** Switches the whole app to another role from the account menu (mock API only). */
async function previewAs(page: Page, role: 'Owner' | 'Admin' | 'Staff' | 'Viewer'): Promise<void> {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitemradio', { name: new RegExp(`^${role}`) }).click();
  await page.keyboard.press('Escape');
}

/** Rows of the list: table rows on desktop, cards on phones. */
const rows = (page: Page, isMobile: boolean) =>
  isMobile ? page.getByRole('list', { name: 'Customers' }).getByRole('listitem') : page.locator('tbody tr');

const tab = (page: Page, name: string) => page.getByRole('tab', { name: new RegExp(`^${name}`) });

/** Waits until the dimmed previous list has been replaced by the new one. */
const settled = (page: Page) => expect(page.locator('.opacity-60')).toHaveCount(0);

const cents = (text: string): number => Math.round(Number(text.replace(/[^\d.]/g, '')) * 100);

/** Money shown in the "Total spent" row of the customer card of an order. */
const orderCustomerSpent = async (page: Page): Promise<number> =>
  cents(await page.getByText('Total spent', { exact: true }).locator('xpath=following-sibling::dd').innerText());

test.describe('customers', () => {
  test.beforeEach(async ({ signedIn: page, isMobile }) => {
    await page.goto('/customers');
    await expect(rows(page, isMobile)).toHaveCount(10);
  });

  test('is in the menu and filters VIP, keeping everything in the URL', async ({ signedIn: page, isMobile }) => {
    if (!isMobile) await expect(page.getByRole('link', { name: 'Customers' }).first()).toBeVisible();
    const total = Number((await tab(page, 'All').innerText()).replace(/\D/g, ''));
    expect(total).toBe(800);

    await tab(page, 'VIP').click();
    await expect(page).toHaveURL(/segment=vip/);
    await settled(page);
    const vips = Number((await tab(page, 'VIP').innerText()).replace(/\D/g, ''));
    expect(vips).toBeGreaterThan(20);
    expect(vips).toBeLessThan(80);
    await expect(page.getByText(/top 5% of customers by total spent/)).toBeVisible();
    await expect(rows(page, isMobile)).toHaveCount(Math.min(vips, 10));

    await page.reload();
    await expect(tab(page, 'VIP')).toHaveAttribute('aria-selected', 'true');
    await expect(rows(page, isMobile)).toHaveCount(Math.min(vips, 10));
  });

  test('searches, filters by country and sorts by total spent', async ({ signedIn: page, isMobile }) => {
    await page.getByRole('combobox', { name: 'Country' }).selectOption('DE');
    await expect(page).toHaveURL(/country=DE/);
    await settled(page);
    for (const row of await rows(page, isMobile).all()) await expect(row).toContainText('Germany');

    if (isMobile) await page.getByRole('combobox', { name: 'Sort by' }).selectOption('spent:desc');
    else await page.getByRole('columnheader', { name: /Total spent/ }).getByRole('button').click();
    await expect(page).toHaveURL(/sort=-spent/);

    await page.getByRole('button', { name: 'Clear' }).click();
    await expect(page).not.toHaveURL(/country=/);
    await page.getByRole('searchbox', { name: 'Search customers' }).fill('zzzz-nobody');
    await expect(page.getByText('No customers match these filters').filter({ visible: true })).toBeVisible();
  });

  test('opens a customer, adds a note and a tag, goes to an order and comes back', async ({ signedIn: page, isMobile }) => {
    await tab(page, 'VIP').click();
    await settled(page);
    const first = rows(page, isMobile).first().getByRole('link').first();
    await first.click();
    await expect(page).toHaveURL(/\/customers\/cus_\d+/);
    const name = (await page.getByRole('heading', { level: 1 }).innerText()).trim();
    expect(name.length).toBeGreaterThan(3);
    await expect(page.getByRole('heading', { name: 'Default address' })).toBeVisible();
    await expect(page.getByLabel('Customer summary')).toContainText('Total spent');

    await page.getByLabel('Add a note').fill('Prefers evening delivery');
    await page.getByRole('button', { name: 'Add note' }).click();
    await expect(page.getByRole('list', { name: 'Notes' })).toContainText('Prefers evening delivery');
    await expect(page.getByRole('list', { name: 'Notes' })).toContainText('Alex Morgan');

    await page.getByLabel('Add a tag').fill('wholesale');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByRole('list', { name: 'Tags' })).toContainText('wholesale');

    // To an order of theirs and back (browser back): the note and the tag are still there.
    await page.getByRole('list', { name: 'Customer orders' }).getByRole('link').first().click();
    await expect(page).toHaveURL(/\/orders\/ord_\d+/);
    await expect(page.getByRole('link', { name })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/customers\/cus_\d+/);
    await expect(page.getByRole('list', { name: 'Notes' })).toContainText('Prefers evening delivery');
    await expect(page.getByRole('list', { name: 'Tags' })).toContainText('wholesale');

    await page.getByRole('button', { name: 'Remove tag wholesale' }).click();
    await expect(page.getByRole('list', { name: 'Tags' })).toBeHidden();
    await page.getByRole('button', { name: 'Delete note' }).click();
    await expect(page.getByText('No notes yet.')).toBeVisible();

    await page.getByRole('link', { name: 'Back to customers' }).click();
    await expect(page).toHaveURL(/\/customers\?.*segment=vip/);
    await expect(tab(page, 'VIP')).toHaveAttribute('aria-selected', 'true');
  });

  test('a customer card shows 10 orders and "View all" opens the orders of that customer, removable', async ({ signedIn: page, isMobile }) => {
    // Sorted by number of orders: the first one surely has more than 10.
    await page.goto('/customers?sort=-orders');
    await settled(page);
    await rows(page, isMobile).first().getByRole('link').first().click();
    await expect(page).toHaveURL(/\/customers\/cus_\d+/);
    const name = (await page.getByRole('heading', { level: 1 }).innerText()).trim();
    await expect(page.getByRole('list', { name: 'Customer orders' }).getByRole('listitem')).toHaveCount(10);
    await page.getByRole('link', { name: /^View all \d+ orders$/ }).click();
    await expect(page).toHaveURL(/\/orders\?.*customer=cus_\d+/);
    await expect(page.getByTestId('customer-chip')).toContainText(`Customer: ${name}`);
    await page.getByRole('button', { name: 'Remove customer filter' }).click();
    await expect(page).not.toHaveURL(/customer=/);
    await expect(page.getByTestId('customer-chip')).toHaveCount(0);
  });

  test('adds a tag to selected customers from the list', async ({ signedIn: page, isMobile }) => {
    await rows(page, isMobile).first().getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Add tag' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Add tag' }).click();
    await expect(dialog.getByText('Enter a tag')).toBeVisible();
    await dialog.getByLabel('Tag').fill('press');
    await dialog.getByRole('button', { name: 'Add tag' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(/Tag "press" added to 1 customer/)).toBeVisible();
    await expect(rows(page, isMobile).first()).toContainText('press');
  });

  test('refuses an email already used by another customer', async ({ signedIn: page, isMobile }) => {
    const other = (await rows(page, isMobile).nth(1).innerText()).match(/\S+@\S+/)![0];
    await rows(page, isMobile).first().getByRole('link').first().click();
    await page.getByRole('button', { name: 'Edit customer' }).click();
    const dialog = page.getByRole('dialog');

    await dialog.getByLabel('Email').fill('not-an-email');
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(dialog.getByText('Enter a valid email address')).toBeVisible();

    await dialog.getByLabel('Email').fill(other);
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(dialog.getByRole('alert').filter({ hasText: 'already used by' })).toBeVisible();

    await dialog.getByLabel('Name').fill('Renamed Customer');
    await dialog.getByLabel('Email').fill('renamed.customer@mail.test');
    await dialog.getByRole('button', { name: 'Save changes' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Renamed Customer');
    await expect(page.getByText('renamed.customer@mail.test').first()).toBeVisible();
  });

  test('the customer name in an order links to the customer, and a refund changes their total spent', async ({ signedIn: page }) => {
    await page.goto('/orders?status=fulfilled');
    await expect(page.locator('.opacity-60')).toHaveCount(0);
    await page.locator('a[href^="/orders/ord_"]:visible').first().click();
    await expect(page.getByRole('heading', { name: 'Customer' })).toBeVisible();
    const before = await orderCustomerSpent(page);
    const link = page.locator('section', { has: page.getByRole('heading', { name: 'Customer' }) }).locator('a[href^="/customers/"]');
    const name = (await link.innerText()).trim();

    await page.getByRole('button', { name: 'Refund' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Amount (EUR)').fill('1.00');
    await dialog.getByRole('button', { name: 'Refund', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => orderCustomerSpent(page)).toBe(before - 100);

    await link.click();
    await expect(page).toHaveURL(/\/customers\/cus_\d+/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(name);
    expect(cents(await page.getByLabel('Customer summary').locator('div', { hasText: 'Total spent' }).last().locator('dd').innerText())).toBe(before - 100);
    await expect(page.getByRole('list', { name: 'Customer orders' })).toContainText('€1.00 refunded');
  });

  test('a viewer reads customers but cannot change anything', async ({ signedIn: page, isMobile }) => {
    await previewAs(page, 'Viewer');
    await expect(page.getByText('Only Owners, Admins and Staff can edit customers.')).toBeVisible();
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await rows(page, isMobile).first().getByRole('link').first().click();
    await expect(page).toHaveURL(/\/customers\/cus_\d+/);
    await expect(page.getByText('Only Owners, Admins and Staff can edit customers.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit customer' })).toHaveCount(0);
    await expect(page.getByLabel('Add a note')).toHaveCount(0);
    await expect(page.getByLabel('Add a tag')).toHaveCount(0);
    await expect(page.getByRole('switch', { name: 'Marketing emails' })).toBeDisabled();
    await expect(page.getByRole('list', { name: 'Customer orders' })).toBeVisible();
  });

  test('the command palette finds customers by name', async ({ signedIn: page, isMobile }) => {
    test.skip(isMobile, 'Uses the keyboard shortcut');
    const name = (await rows(page, isMobile).nth(2).locator('a.font-medium').innerText()).trim();
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox', { name: /Search|Results/ }).first().fill(name.slice(0, 8));
    const option = page.getByRole('option', { name });
    await expect(option).toBeVisible();
    await option.click();
    await expect(page).toHaveURL(/\/customers\/cus_\d+/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(name);
  });

  test('has no horizontal scroll on phones', async ({ signedIn: page, isMobile }) => {
    test.skip(!isMobile, 'Phone layout only');
    const width = page.viewportSize()!.width;
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await rows(page, isMobile).first().getByRole('link').first().click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
});
