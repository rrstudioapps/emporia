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
  isMobile ? page.getByRole('list', { name: 'Inventory' }).getByRole('listitem') : page.locator('tbody tr');
const productRows = (page: Page, isMobile: boolean) =>
  isMobile ? page.getByRole('list', { name: 'Products' }).getByRole('listitem') : page.locator('tbody tr');

const tab = (page: Page, name: string) => page.getByRole('tab', { name: new RegExp(`^${name}`) });
const SKU = /\b[A-Z]{3}-\d{3}(?:-[A-Z0-9]+)*\b/;

/** Waits until the dimmed previous list has been replaced by the new one. */
const settled = (page: Page) => expect(page.locator('.opacity-60')).toHaveCount(0);

/** First variant of the "Low stock" tab: its SKU and the product it belongs to. */
async function firstLowVariant(page: Page, isMobile: boolean): Promise<{ sku: string; product: string; available: number }> {
  await page.goto('/inventory?level=low');
  const row = rows(page, isMobile).first();
  await expect(row).toContainText('Low');
  const text = await row.innerText();
  const sku = SKU.exec(text)![0];
  const product = (await row.locator('p.font-medium, span.font-medium').first().innerText()).trim();
  const field = row.getByLabel(/Available stock for/);
  const available = Number((await field.count()) ? await field.inputValue() : /(\d+)\s*available/.exec(text)![1]);
  return { sku, product, available };
}

/** Pieces the product row of /products says it has in stock. */
async function productStock(page: Page, isMobile: boolean, sku: string): Promise<number> {
  await page.goto(`/products?q=${encodeURIComponent(sku)}`);
  const row = productRows(page, isMobile).first();
  await expect(row).toContainText(sku.split('-').slice(0, 2).join('-'));
  const match = /(\d+) in stock/.exec(await row.innerText());
  return match ? Number(match[1]) : 0;
}

test.describe('inventory', () => {
  test.beforeEach(async ({ signedIn: page, isMobile }) => {
    await page.goto('/inventory');
    await expect(rows(page, isMobile)).toHaveCount(10);
  });

  test('is in the menu and filters low stock, keeping everything in the URL', async ({ signedIn: page, isMobile }) => {
    if (!isMobile) await expect(page.getByRole('link', { name: 'Inventory' }).first()).toBeVisible();
    const total = Number((await tab(page, 'All').innerText()).replace(/\D/g, ''));
    expect(total).toBeGreaterThan(200);

    await tab(page, 'Low stock').click();
    await expect(page).toHaveURL(/level=low/);
    await settled(page);
    await expect(rows(page, isMobile).first()).toContainText('Low');
    for (const row of await rows(page, isMobile).all()) await expect(row).toContainText('Low');

    await tab(page, 'Out of stock').click();
    await expect(page).toHaveURL(/level=out/);
    await settled(page);
    await expect(rows(page, isMobile).first()).toContainText('Out of stock');

    await tab(page, 'All').click();
    await expect(page).not.toHaveURL(/level=/);
    await page.getByRole('searchbox', { name: 'Search inventory' }).fill('APP-001');
    await expect(page).toHaveURL(/q=APP-001/);
    await settled(page);
    await expect(rows(page, isMobile).first()).toContainText('APP-001');
    await page.getByRole('searchbox', { name: 'Search inventory' }).fill('zzz-no-match');
    await expect(page.getByText('No variants match these filters').filter({ visible: true })).toBeVisible();
    await page.getByRole('button', { name: 'Reset filters' }).filter({ visible: true }).click();
    await expect(rows(page, isMobile)).toHaveCount(10);

    await page.getByRole('combobox', { name: 'Category' }).selectOption('Footwear');
    await expect(page).toHaveURL(/category=Footwear/);
    await page.getByRole('button', { name: 'Clear' }).click();
    await expect(page).not.toHaveURL(/category=/);
    await expect(tab(page, 'All')).toContainText(String(total));
  });

  test('sorts by available stock', async ({ signedIn: page, isMobile }) => {
    if (isMobile) {
      await page.getByRole('combobox', { name: 'Sort by' }).selectOption('available:asc');
    } else {
      await page.getByRole('columnheader', { name: /Available/ }).getByRole('button').click();
      await page.getByRole('columnheader', { name: /Available/ }).getByRole('button').click();
      await expect(page.getByRole('columnheader', { name: /Available/ })).toHaveAttribute('aria-sort', 'ascending');
    }
    await expect(page).toHaveURL(/sort=available/);
    await settled(page);
    await expect(rows(page, isMobile).first()).toContainText('Out of stock');
  });

  test('adjusting the stock shows the new value in Products and in the history', async ({ signedIn: page, isMobile }) => {
    const { sku, available } = await firstLowVariant(page, isMobile);
    const before = await productStock(page, isMobile, sku);

    await page.goto(`/inventory?q=${sku}`);
    await expect(rows(page, isMobile)).toHaveCount(1);
    await page.getByRole('button', { name: `Adjust stock of ${sku}` }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Quantity to add').fill('30');
    await expect(dialog.getByTestId('adjust-preview')).toContainText(`${available}`);
    await expect(dialog.getByTestId('adjust-preview')).toContainText(`${available + 30}`);
    await dialog.getByLabel('Note (optional)').fill('Weekly delivery');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(`Stock updated: ${sku} ${available} → ${available + 30}.`)).toBeVisible();
    await expect(rows(page, isMobile).first()).toContainText('In stock');

    // The same state feeds Products.
    expect(await productStock(page, isMobile, sku)).toBe(before + 30);

    await page.goto(`/inventory?q=${sku}`);
    await page.getByRole('button', { name: `History of ${sku}` }).click();
    const history = page.getByRole('list', { name: 'Stock movements' });
    await expect(history.getByRole('listitem').first()).toContainText('Adjustment · Received');
    await expect(history.getByRole('listitem').first()).toContainText('+30');
    await expect(history.getByRole('listitem').first()).toContainText('Weekly delivery');
    await expect(history.getByRole('listitem').first()).toContainText('Alex Morgan');
    await expect(history).toContainText('Sale · order');
  });

  test('refuses removing more than is in stock', async ({ signedIn: page, isMobile }) => {
    const { sku, available } = await firstLowVariant(page, isMobile);
    await page.getByRole('button', { name: `Adjust stock of ${sku}` }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: 'Remove' }).click();
    await dialog.getByLabel('Quantity to remove').fill(String(available + 1));
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toContainText(`Only ${available} in stock`);
    await expect(dialog).toBeVisible();
  });

  test('edits the stock inline on desktop', async ({ signedIn: page, isMobile }) => {
    test.skip(isMobile, 'Quick edit is a desktop feature; phones use the Adjust dialog.');
    const { sku } = await firstLowVariant(page, false);
    await page.goto(`/inventory?q=${sku}`);
    const field = page.getByLabel(`Available stock for ${sku}`);
    await expect(page.getByRole('button', { name: `Save stock for ${sku}` })).toHaveCount(0);
    await field.fill('41');
    await field.press('Enter');
    await expect(page.getByText(`${sku} `).filter({ hasText: '→ 41' })).toBeVisible();
    await expect(field).toHaveValue('41');
    await page.reload();
    await expect(page.getByLabel(`Available stock for ${sku}`)).toHaveValue('41');
  });

  test('adds stock to several variants at once', async ({ signedIn: page, isMobile }) => {
    await page.goto('/inventory?level=low');
    await expect(rows(page, isMobile).first()).toContainText('Low');
    const first = rows(page, isMobile).nth(0);
    const second = rows(page, isMobile).nth(1);
    const sku = SKU.exec(await first.innerText())![0];
    await first.getByRole('checkbox').check();
    await second.getByRole('checkbox').check();
    const bulk = page.getByRole('region', { name: 'Bulk actions' });
    await expect(bulk).toContainText('2 selected');
    await bulk.getByRole('button', { name: 'Add stock' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Quantity to add to each').fill('50');
    await dialog.getByRole('button', { name: 'Add stock' }).click();
    await expect(page.getByText('Stock added to 2 variants.')).toBeVisible();
    await expect(bulk).toBeHidden();
    // They left the "Low" tab.
    await page.goto(`/inventory?q=${sku}`);
    await expect(rows(page, isMobile)).toHaveCount(1);
    await expect(rows(page, isMobile).first()).toContainText('In stock');
  });

  test('downloads the CSV with the current filters', async ({ signedIn: page }) => {
    await page.goto('/inventory?level=out');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export CSV' }).click();
    expect((await download).suggestedFilename()).toBe('emporia-inventory.csv');
  });

  test('viewer sees everything but cannot adjust', async ({ signedIn: page, isMobile }) => {
    await previewAs(page, 'Viewer');
    await expect(page.getByText('Only Owners, Admins and Staff can adjust stock.')).toBeVisible();
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Adjust stock of/ })).toHaveCount(0);
    await expect(page.getByLabel(/Available stock for/)).toHaveCount(0);
    await expect(rows(page, isMobile)).toHaveCount(10);
    // History is a read.
    await page.getByRole('button', { name: /^History of/ }).first().click();
    await expect(page.getByRole('list', { name: 'Stock movements' })).toBeVisible();
  });

  test('staff can adjust stock, and gets there from a product they cannot edit', async ({ signedIn: page, isMobile }) => {
    await previewAs(page, 'Staff');
    await page.goto('/products');
    await productRows(page, isMobile).first().getByRole('link').first().click();
    await expect(page.getByText('Only Owners and Admins can edit products.')).toBeVisible();
    const name = (await page.getByRole('heading', { level: 1 }).innerText()).trim();
    await page.getByRole('link', { name: 'Manage stock' }).click();
    await expect(page).toHaveURL(/\/inventory\?product=prd_\d+/);
    await expect(page.getByText(`Product: ${name}`)).toBeVisible();
    await expect(page.getByText('Only Owners, Admins and Staff can adjust stock.')).toHaveCount(0);
    const row = rows(page, isMobile).first();
    await expect(row).toContainText(name);
    const sku = SKU.exec(await row.innerText())![0];

    await page.getByRole('button', { name: `Adjust stock of ${sku}` }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: 'Set to' }).click();
    await dialog.getByLabel('New quantity').fill('17');
    await dialog.getByLabel('Reason').selectOption('correction');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText(new RegExp(`Stock updated: ${sku} \\d+ → 17\\.`))).toBeVisible();

    await page.getByRole('button', { name: 'Remove product filter' }).click();
    await expect(page).not.toHaveURL(/product=/);
  });

  test('a low-stock notification arrives when a correction drops a variant under the threshold', async ({ signedIn: page, isMobile }) => {
    await page.goto('/inventory?sort=-available');
    const row = rows(page, isMobile).first();
    await expect(row).toContainText('In stock');
    const sku = SKU.exec(await row.innerText())![0];
    await page.getByRole('button', { name: `Adjust stock of ${sku}` }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: 'Set to' }).click();
    await dialog.getByLabel('New quantity').fill('2');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toBeHidden();
    await page.reload();
    await page.getByRole('button', { name: 'Notifications' }).click();
    await expect(page.getByText(/is running low: 2 left/).first()).toBeVisible();
  });

  test('has no horizontal scroll, also with a dialog open', async ({ signedIn: page, isMobile }) => {
    for (const path of ['/inventory', '/inventory?level=low', '/inventory?product=prd_001']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      await expect(page.locator('app-icon').first()).toBeAttached();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(page.viewportSize()!.width);
    }
    await page.goto('/inventory');
    await expect(rows(page, isMobile)).toHaveCount(10);
    await page.getByRole('button', { name: /^Adjust stock of/ }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^History of/ }).first().click();
    await expect(page.getByRole('list', { name: 'Stock movements' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  });
});
