import { Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** The day `n` days from today: value for <input type="date"> and label as shown in the summary ("Nov 20"). */
function daysFromToday(n: number): { iso: string; label: string } {
  const d = new Date();
  d.setDate(d.getDate() + n);
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { iso, label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) };
}

/** Switches the whole app to another role from the account menu (mock API only). */
async function previewAs(page: Page, role: 'Owner' | 'Admin' | 'Staff' | 'Viewer'): Promise<void> {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitemradio', { name: new RegExp(`^${role}`) }).click();
  await page.keyboard.press('Escape');
}

/** Rows of the list: table rows on desktop, cards on phones. */
const rows = (page: Page, isMobile: boolean) =>
  isMobile ? page.getByRole('list', { name: 'Discount codes' }).getByRole('listitem') : page.locator('tbody tr');

const tab = (page: Page, name: string) => page.getByRole('tab', { name: new RegExp(`^${name}`) });
const tabCount = async (page: Page, name: string) => Number((await tab(page, name).innerText()).replace(/\D/g, ''));

/** Waits until the dimmed previous list has been replaced by the new one. */
const settled = (page: Page) => expect(page.locator('.opacity-60')).toHaveCount(0);

/** The row (or card) of one code. */
const rowOf = (page: Page, isMobile: boolean, code: string) =>
  rows(page, isMobile).filter({ has: page.getByRole('link', { name: code, exact: true }) });

test.describe('discounts', () => {
  test.beforeEach(async ({ signedIn: page, isMobile }) => {
    await page.goto('/discounts');
    await expect(rows(page, isMobile).first()).toBeVisible();
    await expect(tab(page, 'All')).toContainText(/\d/);
    await settled(page);
  });

  test('is in the menu, counts every status and keeps filters in the URL', async ({ signedIn: page, isMobile }) => {
    if (!isMobile) await expect(page.getByRole('link', { name: 'Discounts' }).first()).toBeVisible();
    const all = await tabCount(page, 'All');
    expect(all).toBe(12);
    const parts = [await tabCount(page, 'Active'), await tabCount(page, 'Scheduled'), await tabCount(page, 'Expired'), await tabCount(page, 'Disabled')];
    expect(parts.reduce((a, b) => a + b, 0)).toBe(all);
    expect(parts.every((n) => n > 0)).toBe(true);

    await tab(page, 'Disabled').click();
    await expect(page).toHaveURL(/status=disabled/);
    await settled(page);
    await expect(rows(page, isMobile)).toHaveCount(parts[3]);
    await expect(rowOf(page, isMobile, 'OLDWELCOME5')).toBeVisible();

    await page.reload();
    await expect(tab(page, 'Disabled')).toHaveAttribute('aria-selected', 'true');
    await expect(rows(page, isMobile)).toHaveCount(parts[3]);

    await page.getByRole('button', { name: 'Clear' }).click();
    await page.getByRole('searchbox', { name: 'Search codes' }).fill('black');
    await expect(page).toHaveURL(/q=black/);
    await settled(page);
    await expect(rows(page, isMobile)).toHaveCount(2);
    await page.getByRole('searchbox', { name: 'Search codes' }).fill('zzzz');
    await expect(page.getByText('No discount codes match these filters').filter({ visible: true })).toBeVisible();
  });

  test('sorts by usage', async ({ signedIn: page, isMobile }) => {
    if (isMobile) await page.getByRole('combobox', { name: 'Sort by' }).selectOption('usage:desc');
    else await page.getByRole('columnheader', { name: /Usage/ }).getByRole('button').click();
    await expect(page).toHaveURL(/sort=-usage/);
    await settled(page);
    const used = await rows(page, isMobile).evaluateAll((els) =>
      els.map((e) => Number(/(\d+)\s*(?:\/ \d+|uses?)/.exec(e.textContent ?? '')?.[1] ?? -1)),
    );
    expect(used).toEqual([...used].sort((a, b) => b - a));
  });

  test('creates a percentage code on a category with a minimum and a limit, then finds it in the list', async ({ signedIn: page, isMobile }) => {
    await page.getByRole('link', { name: 'New discount' }).click();
    await expect(page).toHaveURL(/\/discounts\/new$/);
    await page.getByLabel('Discount code').fill('autumn 15');
    await expect(page.getByLabel('Discount code')).toHaveValue('AUTUMN15');
    await page.getByLabel('Percentage off').fill('15');
    await page.getByRole('radio', { name: 'Specific categories' }).check();
    await page.getByRole('checkbox', { name: 'Apparel' }).check();
    await page.getByRole('radio', { name: 'Minimum amount' }).check();
    await page.getByLabel('Minimum order amount (EUR)').fill('50');
    await page.getByLabel('Total number of uses (optional)').fill('100');
    // always in the future (the code must be scheduled): 7 to 18 days from today
    const start = daysFromToday(7);
    const end = daysFromToday(18);
    await page.getByLabel('Start date').fill(start.iso);
    await page.getByLabel('End date (optional)').fill(end.iso);
    await expect(page.getByTestId('discount-summary')).toHaveText(`15% off Apparel · min. €50.00 · 100 uses · ${start.label} – ${end.label}`);

    await page.getByRole('button', { name: 'Create discount' }).click();
    await expect(page).toHaveURL(/\/discounts\/AUTUMN15$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('AUTUMN15');
    await expect(page.getByText('Scheduled').first()).toBeVisible();
    await expect(page.getByTestId('discount-summary')).toContainText('15% off Apparel');
    await expect(page.getByLabel('Discount statistics')).toContainText('0 / 100');

    await page.getByRole('link', { name: 'Back to discounts' }).click();
    await settled(page);
    const row = rowOf(page, isMobile, 'AUTUMN15');
    await expect(row).toBeVisible();
    await expect(row).toContainText('15% off');
    await expect(row).toContainText('min. €50.00');
    await expect(row).toContainText('Apparel');
    await expect(row).toContainText('0 / 100');
    await expect(row).toContainText('Scheduled');
    expect(await tabCount(page, 'All')).toBe(13);
    expect(await tabCount(page, 'Scheduled')).toBeGreaterThan(1);

    await page.reload();
    await expect(rowOf(page, isMobile, 'AUTUMN15')).toBeVisible();
  });

  test('validates the form and refuses a code that already exists', async ({ signedIn: page }) => {
    await page.goto('/discounts/new');
    await page.getByRole('button', { name: 'Create discount' }).click();
    await expect(page.getByText('Enter a code')).toBeVisible();
    await expect(page.getByText('Enter a whole number from 1 to 100')).toBeVisible();

    await page.getByLabel('Discount code').fill('WELCOME10');
    await page.getByLabel('Percentage off').fill('150');
    await expect(page.getByText('Enter a whole number from 1 to 100')).toBeVisible();
    await page.getByLabel('Percentage off').fill('10');
    await page.getByLabel('End date (optional)').fill('2020-01-01');
    await expect(page.getByText('The end date must be after the start date')).toBeVisible();
    await page.getByLabel('End date (optional)').fill('');
    await page.getByRole('button', { name: 'Create discount' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'already exists' })).toBeVisible();
    await expect(page).toHaveURL(/\/discounts\/new$/);

    await page.getByRole('button', { name: 'Generate' }).click();
    await expect(page.getByLabel('Discount code')).toHaveValue(/^SAVE-[A-Z0-9]{6}$/);
  });

  test('picks specific products by searching and shows them in the summary', async ({ signedIn: page }) => {
    await page.goto('/discounts/new');
    await page.getByLabel('Percentage off').fill('20');
    await page.getByRole('radio', { name: 'Specific products' }).check();
    await page.getByRole('searchbox', { name: 'Products' }).fill('jacket');
    const first = page.getByRole('list', { name: 'Matching products' }).getByRole('button').first();
    await expect(first).toBeVisible();
    await first.click();
    await expect(page.getByRole('list', { name: 'Selected products' }).getByRole('listitem')).toHaveCount(1);
    await expect(page.getByTestId('discount-summary')).toContainText(/^20% off .*Jacket/);
  });

  test('disables codes in bulk, enables them again and deletes with a confirmation', async ({ signedIn: page, isMobile }) => {
    const disabledBefore = await tabCount(page, 'Disabled');
    await rowOf(page, isMobile, 'WELCOME10').getByRole('checkbox').check();
    await rowOf(page, isMobile, 'NEWSLETTER5').getByRole('checkbox').check();
    const bulk = page.getByRole('region', { name: 'Bulk actions' });
    await expect(bulk).toContainText('2 selected');
    await bulk.getByRole('button', { name: 'Disable' }).click();
    await expect(page.getByText('2 codes disabled.')).toBeVisible();
    await settled(page);
    expect(await tabCount(page, 'Disabled')).toBe(disabledBefore + 2);
    await expect(rowOf(page, isMobile, 'WELCOME10')).toContainText('Disabled');
    await expect(bulk).toBeHidden();

    await rowOf(page, isMobile, 'WELCOME10').getByRole('checkbox').check();
    await page.getByRole('region', { name: 'Bulk actions' }).getByRole('button', { name: 'Enable' }).click();
    await expect(page.getByText('1 code enabled.')).toBeVisible();
    await settled(page);
    await expect(rowOf(page, isMobile, 'WELCOME10')).toContainText('Active');

    await rowOf(page, isMobile, 'NEWSLETTER5').getByRole('checkbox').check();
    await page.getByRole('region', { name: 'Bulk actions' }).getByRole('button', { name: 'Delete' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Delete discount code?' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Keep' }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole('region', { name: 'Bulk actions' }).getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete code' }).click();
    await expect(page.getByText('1 code deleted.')).toBeVisible();
    await settled(page);
    await expect(rowOf(page, isMobile, 'NEWSLETTER5')).toHaveCount(0);
    expect(await tabCount(page, 'All')).toBe(11);
  });

  test('a code page shows usage, revenue, discount given and links to its latest orders', async ({ signedIn: page, isMobile }) => {
    await tab(page, 'Expired').click();
    await settled(page);
    await rowOf(page, isMobile, 'BLACKFRIDAY25').getByRole('link', { name: 'BLACKFRIDAY25' }).click();
    await expect(page).toHaveURL(/\/discounts\/BLACKFRIDAY25$/);
    const stats = page.getByLabel('Discount statistics');
    await expect(stats).toContainText('Uses');
    await expect(stats).toContainText('Revenue');
    await expect(stats).toContainText('Discount given');
    await expect(stats).toContainText(/€[\d,]+\.\d\d/);
    const orders = page.getByRole('list', { name: 'Orders with this code' }).getByRole('listitem');
    await expect(orders).toHaveCount(10);
    await orders.first().getByRole('link').click();
    await expect(page).toHaveURL(/\/orders\/ord_\d+/);
    await expect(page.getByText('BLACKFRIDAY25').first()).toBeVisible();
    await page.goBack();
    await page.getByRole('link', { name: 'Back to discounts' }).click();
    await expect(page).toHaveURL(/\/discounts\?.*status=expired/);
  });

  test('asks before leaving a form with unsaved changes, and saves edits', async ({ signedIn: page }) => {
    await page.goto('/discounts/WELCOME10');
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    await page.getByLabel('Percentage off').fill('12');
    await page.getByRole('link', { name: 'Back to discounts' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Discard unsaved changes?' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Keep editing' }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/discounts\/WELCOME10$/);
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Discount saved.')).toBeVisible();
    await expect(page.getByTestId('discount-summary')).toContainText('12% off');
    await page.getByRole('button', { name: 'Disable' }).click();
    await expect(page.getByText('WELCOME10 disabled.')).toBeVisible();
    await page.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete code' }).click();
    await expect(page).toHaveURL(/\/discounts$/);
    await expect(page.getByText('WELCOME10 deleted.')).toBeVisible();
  });

  test('staff reads codes but cannot change anything', async ({ signedIn: page, isMobile }) => {
    await previewAs(page, 'Staff');
    await expect(page.getByText('Only Owners and Admins can manage discounts.')).toBeVisible();
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'New discount' })).toHaveCount(0);
    await rowOf(page, isMobile, 'WELCOME10').getByRole('link', { name: 'WELCOME10' }).click();
    await expect(page).toHaveURL(/\/discounts\/WELCOME10$/);
    await expect(page.getByText('Only Owners and Admins can manage discounts.')).toBeVisible();
    await expect(page.getByLabel('Discount code')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
    await expect(page.getByLabel('Discount statistics')).toBeVisible();
    await page.goto('/discounts/new');
    await expect(page.getByRole('heading', { name: /access/i })).toBeVisible();
  });

  test('an admin can manage codes too', async ({ signedIn: page }) => {
    await previewAs(page, 'Admin');
    await expect(page.getByRole('link', { name: 'New discount' })).toBeVisible();
    await expect(page.getByText('Only Owners and Admins can manage discounts.')).toHaveCount(0);
  });

  test('has no horizontal scroll on phones', async ({ signedIn: page, isMobile }) => {
    test.skip(!isMobile, 'Phone layout only');
    const width = page.viewportSize()!.width;
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.goto('/discounts/WELCOME10');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.goto('/discounts/new');
    await page.getByRole('radio', { name: 'Specific categories' }).check();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
});
