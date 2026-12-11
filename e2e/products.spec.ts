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
  isMobile ? page.getByRole('list', { name: 'Products' }).getByRole('listitem') : page.locator('tbody tr');

const tab = (page: Page, name: string) => page.getByRole('tab', { name: new RegExp(`^${name}`) });
const tabCount = async (page: Page, name: string) => Number((await tab(page, name).innerText()).replace(/\D/g, ''));

/** Waits until the dimmed previous list has been replaced by the new one. */
const settled = (page: Page) => expect(page.locator('.opacity-60')).toHaveCount(0);

/** Adds an option with its values (chips) in the form: `n` is the option number, 1 or 2. */
async function addOption(page: Page, n: 1 | 2, name: string, values: string[]): Promise<void> {
  await page.getByRole('button', { name: 'Add option' }).click();
  await page.getByLabel(`Option ${n} name`).fill(name);
  const input = page.locator(`#option-value-n${n}`);
  for (const v of values) {
    await input.fill(v);
    await input.press('Enter');
    await expect(page.getByRole('button', { name: `Remove ${v} from ${name}` })).toBeVisible();
  }
}

test.describe('products', () => {
  test.beforeEach(async ({ signedIn: page, isMobile }) => {
    await page.goto('/products');
    await expect(rows(page, isMobile)).toHaveCount(10);
  });

  test('searches and filters, keeping everything in the URL', async ({ signedIn: page, isMobile }) => {
    const total = await tabCount(page, 'All');
    expect(total).toBeGreaterThan(100);

    await tab(page, 'Draft').click();
    await expect(page).toHaveURL(/status=draft/);
    await expect(rows(page, isMobile).first()).toContainText('Draft');
    await tab(page, 'All').click();
    await expect(page).not.toHaveURL(/status=/);

    await page.getByRole('searchbox', { name: 'Search products' }).fill('APP-001');
    await expect(page).toHaveURL(/q=APP-001/);
    await expect(rows(page, isMobile)).toHaveCount(1);
    await expect(rows(page, isMobile).first()).toContainText('APP-001');
    // Variant SKUs are searchable too.
    await page.getByRole('searchbox', { name: 'Search products' }).fill('APP-001-');
    await expect(rows(page, isMobile)).toHaveCount(1);

    await page.getByRole('searchbox', { name: 'Search products' }).fill('zzz-no-match');
    await expect(page.getByText('No products match these filters').filter({ visible: true })).toBeVisible();
    await page.getByRole('button', { name: 'Reset filters' }).filter({ visible: true }).click();
    await expect(rows(page, isMobile)).toHaveCount(10);

    await page.getByRole('combobox', { name: 'Category' }).selectOption('Footwear');
    await expect(page).toHaveURL(/category=Footwear/);
    await expect(tab(page, 'All')).toContainText('14');
    await page.getByRole('combobox', { name: 'Stock level' }).selectOption('low');
    await expect(page).toHaveURL(/stock=low/);
    await settled(page);
    await page.getByRole('button', { name: 'Clear' }).click();
    await expect(page).not.toHaveURL(/category=|stock=/);
    await expect(tab(page, 'All')).toContainText(String(total));
  });

  test('sorts by price and stock', async ({ signedIn: page, isMobile }) => {
    if (isMobile) {
      await page.getByRole('combobox', { name: 'Sort by' }).selectOption('price:desc');
    } else {
      await page.getByRole('columnheader', { name: /Price/ }).getByRole('button').click();
      await expect(page.getByRole('columnheader', { name: /Price/ })).toHaveAttribute('aria-sort', 'descending');
    }
    await expect(page).toHaveURL(/sort=-price/);
    await settled(page);
    const first = await rows(page, isMobile).first().innerText();
    expect(first).toMatch(/€\d/);
    if (!isMobile) {
      await page.getByRole('columnheader', { name: /Inventory/ }).getByRole('button').click();
      await expect(page).toHaveURL(/sort=-stock/);
    }
  });

  test('opens a product and "Back to products" keeps the filters', async ({ signedIn: page, isMobile }) => {
    await tab(page, 'Active').click();
    await expect(page).toHaveURL(/status=active/);
    await settled(page);
    await rows(page, isMobile).first().getByRole('link').first().click();
    await expect(page).toHaveURL(/\/products\/prd_\d+/);
    await expect(page.getByRole('heading', { name: 'Sales' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Options and variants' })).toBeVisible();
    await page.getByRole('link', { name: 'Back to products' }).click();
    await expect(page).toHaveURL(/\/products\?.*status=active/);
    await expect(tab(page, 'Active')).toHaveAttribute('aria-selected', 'true');
  });

  test('creates a product with two options and checks the generated variants', async ({ signedIn: page }) => {
    await page.getByRole('link', { name: 'New product' }).click();
    await expect(page).toHaveURL(/\/products\/new$/);

    // Required fields are checked.
    await page.getByRole('button', { name: 'Create product' }).click();
    await expect(page.getByText('Enter a product name')).toBeVisible();
    await expect(page.getByText('Choose a category')).toBeVisible();

    await page.getByLabel('Name', { exact: true }).fill('Playwright Tee');
    await page.getByLabel('Category').selectOption('Apparel');
    await page.getByLabel('Price (EUR)').fill('30');
    await page.getByLabel('Cost per item (EUR)').fill('12');
    await expect(page.getByText('Margin 60%')).toBeVisible();
    await page.getByLabel('SKU', { exact: true }).fill('pw-tee');
    await page.getByLabel('Compare-at price (optional)').fill('25');
    await page.getByLabel('Compare-at price (optional)').blur();
    await expect(page.getByText('The compare-at price must be greater than the price')).toBeVisible();
    await page.getByLabel('Compare-at price (optional)').fill('40');

    await addOption(page, 1, 'Size', ['S', 'M']);
    await addOption(page, 2, 'Color', ['Red', 'Blue']);
    const variants = page.getByRole('list', { name: 'Variants' }).getByRole('listitem');
    await expect(variants).toHaveCount(4);
    await expect(page.getByLabel('SKU for S / Red')).toHaveValue('PW-TEE-S-RED');
    await page.getByLabel('Stock for S / Red').fill('8');
    await page.getByLabel('Price for M / Blue (optional)').fill('34.50');
    await page.getByRole('button', { name: 'Remove M / Red' }).click();
    await expect(variants).toHaveCount(3);

    await page.getByRole('button', { name: 'Create product' }).click();
    await expect(page).toHaveURL(/\/products\/prd_\d+$/);
    await expect(page.getByText('Product Playwright Tee created.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Playwright Tee');
    await expect(variants).toHaveCount(3);
    await expect(page.getByLabel('Stock for S / Red')).toHaveValue('8');
    await expect(page.getByLabel('Price for M / Blue (optional)')).toHaveValue('34.50');
    await expect(page.getByLabel('SKU for S / Blue')).toHaveValue('PW-TEE-S-BLUE');
    await expect(page.getByRole('list', { name: 'Latest orders' })).toContainText('No orders yet.');

    // It shows up in the list, as a draft with a price range.
    await page.goto('/products?q=PW-TEE');
    await expect(page.getByText('Playwright Tee').filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText('€30.00 – €34.50').filter({ visible: true })).toBeVisible();
  });

  test('refuses an SKU that another product already uses', async ({ signedIn: page }) => {
    await page.goto('/products/new');
    await page.getByLabel('Name', { exact: true }).fill('Clash');
    await page.getByLabel('Category').selectOption('Home');
    await page.getByLabel('Price (EUR)').fill('10');
    await page.getByLabel('Cost per item (EUR)').fill('0');
    await page.getByLabel('SKU', { exact: true }).fill('APP-001');
    await page.getByRole('button', { name: 'Create product' }).click();
    await expect(page.getByRole('alert').filter({ hasText: /already used by/ })).toBeVisible();
    await expect(page).toHaveURL(/\/products\/new$/);
  });

  test('edits the price, warns about unsaved changes and keeps the change after a reload', async ({ signedIn: page, isMobile }) => {
    await tab(page, 'Active').click();
    await settled(page);
    await rows(page, isMobile).first().getByRole('link').first().click();
    await expect(page).toHaveURL(/\/products\/prd_\d+/);
    const save = page.getByRole('button', { name: 'Save changes' });
    await expect(save).toBeDisabled();

    await page.getByLabel('Price (EUR)').fill('77.77');
    await expect(save).toBeEnabled();
    // Leaving with changes asks first.
    await page.getByRole('link', { name: 'Back to products' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Discard unsaved changes?' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Keep editing' }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/products\/prd_\d+/);

    await save.click();
    await expect(page.getByText('Product saved.')).toBeVisible();
    await expect(save).toBeDisabled();
    await page.reload();
    await expect(page.getByLabel('Price (EUR)')).toHaveValue('77.77');
    // No more warning once saved.
    await page.getByRole('link', { name: 'Back to products' }).click();
    await expect(page).toHaveURL(/\/products/);
    await expect(page.getByRole('dialog')).toBeHidden();
  });

  test('deletes a product from its page after confirming', async ({ signedIn: page, isMobile }) => {
    await rows(page, isMobile).first().getByRole('link').first().click();
    await expect(page).toHaveURL(/\/products\/prd_\d+/);
    await page.getByRole('button', { name: 'Delete' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Delete product?' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Delete product' }).click();
    await expect(page).toHaveURL(/\/products(\?.*)?$/);
    await expect(page.getByText(/ deleted\./)).toBeVisible();
    await expect(tab(page, 'All')).toContainText('119');
  });

  test('archives several products at once', async ({ signedIn: page, isMobile }) => {
    await tab(page, 'Active').click();
    await expect(page).toHaveURL(/status=active/);
    await settled(page);
    const active = await tabCount(page, 'Active');
    const archived = await tabCount(page, 'Archived');
    await rows(page, isMobile).nth(0).getByRole('checkbox').check();
    await rows(page, isMobile).nth(1).getByRole('checkbox').check();
    const bulk = page.getByRole('region', { name: 'Bulk actions' });
    await expect(bulk).toContainText('2 selected');
    await bulk.getByRole('button', { name: 'Archive' }).click();
    await expect(page.getByText('2 products archived.')).toBeVisible();
    await expect(tab(page, 'Active')).toContainText(String(active - 2));
    await expect(tab(page, 'Archived')).toContainText(String(archived + 2));
    await expect(bulk).toBeHidden();
  });

  for (const role of ['Staff', 'Viewer'] as const) {
    test(`${role} sees products read-only`, async ({ signedIn: page, isMobile }) => {
      await previewAs(page, role);
      await expect(page.getByRole('link', { name: 'New product' })).toBeHidden();
      await expect(rows(page, isMobile).first().getByRole('checkbox')).toHaveCount(0);
      await rows(page, isMobile).first().getByRole('link').first().click();
      await expect(page).toHaveURL(/\/products\/prd_\d+/);
      await expect(page.getByText('Only Owners and Admins can edit products.')).toBeVisible();
      await expect(page.getByRole('button', { name: /Save changes|Delete|Create product/ })).toHaveCount(0);
      await expect(page.locator('input')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Sales' })).toBeVisible();
      await expect(page.getByRole('list', { name: 'Variants' })).toBeVisible();

      // Creating is not for them either.
      await page.goto('/products/new');
      await expect(page.getByRole('heading', { name: /access/i })).toBeVisible();
    });
  }

  test('an unknown product shows "Product not found"', async ({ signedIn: page }) => {
    await page.goto('/products/prd_0');
    await expect(page.getByRole('heading', { name: 'Product not found' })).toBeVisible();
    await page.getByRole('link', { name: 'Go to products' }).click();
    await expect(page).toHaveURL(/\/products$/);
  });

  test('a refund with restock in an order raises the stock shown in Products', async ({ signedIn: page, isMobile }) => {
    // Open a fulfilled order and note what its first product is and how many units it holds.
    await page.goto('/orders?status=fulfilled');
    const orderRows = isMobile ? page.getByRole('list', { name: 'Orders' }).getByRole('listitem') : page.locator('tbody tr');
    await expect(orderRows.first()).toContainText('Fulfilled');
    await orderRows.first().getByRole('link', { name: /#\d{4}/ }).click();
    await expect(page).toHaveURL(/\/orders\/ord_\d+/);
    const orderUrl = page.url();
    const lines = page.locator('section[aria-labelledby=items-title] li');
    await expect(lines.first()).toBeVisible();
    const name = (await lines.first().locator('p.font-medium').first().innerText()).trim();
    let units = 0;
    for (const line of await lines.all()) {
      if ((await line.locator('p.font-medium').first().innerText()).trim() === name) {
        units += Number(/(\d+) ×/.exec(await line.innerText())![1]);
      }
    }

    const stockOf = async () => {
      await page.goto(`/products?q=${encodeURIComponent(name)}`);
      const row = rows(page, isMobile).first();
      await expect(row).toContainText(name);
      const text = await row.innerText();
      const match = /(\d+) in stock/.exec(text);
      return match ? Number(match[1]) : 0;
    };
    const before = await stockOf();

    await page.goto(orderUrl);
    await page.getByRole('button', { name: 'Refund' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('switch', { name: /Restock items/ })).toBeChecked();
    await dialog.getByRole('button', { name: 'Refund', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(/Refund recorded for order/)).toBeVisible();
    await expect(page.getByRole('list', { name: 'Order history' })).toContainText('items restocked');

    expect(await stockOf()).toBe(before + units);
  });

  test('has no horizontal scroll on the list, the form and the new product page', async ({ signedIn: page, isMobile }) => {
    const href = (await rows(page, isMobile).first().getByRole('link').first().getAttribute('href'))!;
    for (const path of ['/products', href, '/products/new']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      await expect(page.locator('app-icon').first()).toBeAttached();
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth, path).toBeLessThanOrEqual(page.viewportSize()!.width);
    }
    // Also with two options and their variants on screen.
    await page.goto('/products/new');
    await page.getByLabel('SKU', { exact: true }).fill('SCROLL-1');
    await addOption(page, 1, 'Size', ['S', 'M', 'L']);
    await addOption(page, 2, 'Color', ['Red', 'Dark Blue']);
    await expect(page.getByRole('list', { name: 'Variants' }).getByRole('listitem')).toHaveCount(6);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  });
});
