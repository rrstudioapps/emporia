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
  isMobile ? page.getByRole('list', { name: 'Orders' }).getByRole('listitem') : page.locator('tbody tr');

const tab = (page: Page, name: string) => page.getByRole('tab', { name: new RegExp(`^${name}`) });

/** What the first row of each tab shows, to wait until the new list has replaced the previous one. */
const FIRST_ROW_TEXT: Record<string, string> = { Unfulfilled: 'Unfulfilled', Unpaid: 'Payment pending', Fulfilled: 'Fulfilled' };

/** Selects a tab and waits until its orders are on screen. */
async function openTab(page: Page, isMobile: boolean, name: string): Promise<void> {
  await tab(page, name).click();
  await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true');
  await expect(rows(page, isMobile).first()).toContainText(FIRST_ROW_TEXT[name]);
  // The previous list stays (dimmed) while the next one loads: wait until it is gone.
  await expect(page.locator('.opacity-60')).toHaveCount(0);
}

/** Opens the first order of a status tab and waits for its page. */
async function openFirst(page: Page, isMobile: boolean, tabName: string): Promise<void> {
  await openTab(page, isMobile, tabName);
  await rows(page, isMobile).first().getByRole('link', { name: /#\d{4}/ }).click();
  await expect(page).toHaveURL(/\/orders\/ord_\d+/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Order #');
}

test.describe('orders', () => {
  test.beforeEach(async ({ signedIn: page, isMobile }) => {
    await page.goto('/orders');
    await expect(rows(page, isMobile)).toHaveCount(10);
  });

  test('filters by tab, searches and keeps everything in the URL', async ({ signedIn: page, isMobile }) => {
    await tab(page, 'Unpaid').click();
    await expect(page).toHaveURL(/status=unpaid/);
    await expect(rows(page, isMobile).first()).toContainText('Payment pending');

    await tab(page, 'All').click();
    await page.getByRole('searchbox', { name: 'Search orders' }).fill('#1001');
    await expect(rows(page, isMobile)).toHaveCount(1);
    await expect(rows(page, isMobile).first()).toContainText('#1001');
    await expect(page).toHaveURL(/q=%231001/);

    await page.getByRole('searchbox', { name: 'Search orders' }).fill('zzz-no-match');
    await expect(page.getByText('No orders match these filters').filter({ visible: true })).toBeVisible();
    await page.getByRole('button', { name: 'Reset filters' }).click();
    await expect(rows(page, isMobile)).toHaveCount(10);
  });

  test('filters by channel and period and sorts by total', async ({ signedIn: page, isMobile }) => {
    await page.getByRole('combobox', { name: 'Period' }).selectOption('7d');
    await expect(page).toHaveURL(/period=7d/);
    await page.getByRole('combobox', { name: 'Channel' }).selectOption('pos');
    await expect(page).toHaveURL(/channel=pos/);
    await expect(rows(page, isMobile).first()).toBeVisible();
    await page.getByRole('button', { name: 'Clear' }).click();
    await expect(page).not.toHaveURL(/period=/);

    if (isMobile) {
      await page.getByRole('combobox', { name: 'Sort by' }).selectOption('total:desc');
    } else {
      await page.getByRole('columnheader', { name: /Total/ }).getByRole('button').click();
      await expect(page.getByRole('columnheader', { name: /Total/ })).toHaveAttribute('aria-sort', 'descending');
    }
    await expect(page).toHaveURL(/sort=-total/);
  });

  test('opens an order and "Back to orders" keeps the filters', async ({ signedIn: page, isMobile }) => {
    await openFirst(page, isMobile, 'Unfulfilled');
    await expect(page.getByRole('heading', { name: 'Items' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Customer' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Shipping address' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Order history' })).toContainText('Payment received');

    await page.getByRole('link', { name: 'Back to orders' }).click();
    await expect(page).toHaveURL(/\/orders\?.*status=unfulfilled/);
    await expect(tab(page, 'Unfulfilled')).toHaveAttribute('aria-selected', 'true');
  });

  test('clicking a table row opens the order', async ({ signedIn: page, isMobile }) => {
    test.skip(isMobile, 'Phones use cards with a link');
    await page.locator('tbody tr').first().getByRole('cell').nth(3).click();
    await expect(page).toHaveURL(/\/orders\/ord_\d+/);
  });

  test('fulfils an order with a tracking number', async ({ signedIn: page, isMobile }) => {
    await openFirst(page, isMobile, 'Unfulfilled');
    await page.getByRole('button', { name: 'Fulfill' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('switch', { name: /Notify customer/ })).toBeChecked();

    // Tracking is required.
    await dialog.getByRole('button', { name: 'Mark as fulfilled' }).click();
    await expect(dialog.getByText('Enter the tracking number')).toBeVisible();

    await dialog.getByLabel('Carrier').selectOption('UPS');
    await dialog.getByLabel('Tracking number').fill('1Z999AA10123456784');
    await dialog.getByRole('button', { name: 'Mark as fulfilled' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(/marked as fulfilled\./)).toBeVisible();
    await expect(page.getByRole('list', { name: 'Order history' })).toContainText('Shipped with UPS');
    await expect(page.getByRole('list', { name: 'Order history' })).toContainText('1Z999AA10123456784');
    await expect(page.getByRole('button', { name: 'Fulfill' })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Cancel order' })).toBeHidden();

    // The change survives a reload.
    await page.reload();
    await expect(page.getByRole('list', { name: 'Order history' })).toContainText('1Z999AA10123456784');
  });

  test('marks several orders as fulfilled and skips the ones that cannot ship', async ({ signedIn: page, isMobile }) => {
    await openTab(page, isMobile, 'Unfulfilled');
    const count = Number((await tab(page, 'Unfulfilled').innerText()).replace(/\D/g, ''));
    await rows(page, isMobile).nth(0).getByRole('checkbox').check();
    await rows(page, isMobile).nth(1).getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Mark as fulfilled' }).click();
    await expect(page.getByText('2 orders marked as fulfilled.')).toBeVisible();
    await expect(tab(page, 'Unfulfilled')).toContainText(String(count - 2));

    // An unpaid order is skipped with a clear message.
    await openTab(page, isMobile, 'Unpaid');
    await rows(page, isMobile).first().getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Mark as fulfilled' }).click();
    await expect(page.getByText(/None of the selected order can be fulfilled/)).toBeVisible();
  });

  test('refunds partly and then in full', async ({ signedIn: page, isMobile }) => {
    await openFirst(page, isMobile, 'Fulfilled');
    await page.getByRole('button', { name: 'Refund' }).click();
    const dialog = page.getByRole('dialog');
    const amount = dialog.getByLabel('Amount (EUR)');
    const full = await amount.inputValue();
    expect(Number(full)).toBeGreaterThan(0);

    // More than what is refundable, and zero, are refused.
    await amount.fill(String(Number(full) + 1));
    await dialog.getByRole('button', { name: 'Refund', exact: true }).click();
    await expect(dialog.getByText(/The amount can't exceed/)).toBeVisible();
    await amount.fill('0');
    await dialog.getByRole('button', { name: 'Refund', exact: true }).click();
    await expect(dialog.getByText('Enter an amount greater than zero')).toBeVisible();

    await amount.fill('1.00');
    await dialog.getByLabel('Reason (optional)').fill('Scratched box');
    await dialog.getByRole('button', { name: 'Refund', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(/Refund recorded for order/)).toBeVisible();
    await expect(page.getByText('Partially refunded').first()).toBeVisible();
    await expect(page.getByRole('list', { name: 'Order history' })).toContainText('Reason: Scratched box');
    await expect(page.getByText('Net', { exact: true })).toBeVisible();

    // The second refund starts from what is left; refunding it all closes the order.
    await page.getByRole('button', { name: 'Refund' }).click();
    const left = Number(full) - 1;
    await expect(dialog.getByLabel('Amount (EUR)')).toHaveValue(left.toFixed(2));
    await dialog.getByRole('button', { name: 'Refund', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Refunded', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Refund' })).toBeHidden();
  });

  test('cancels an unpaid order after confirming', async ({ signedIn: page, isMobile }) => {
    await openFirst(page, isMobile, 'Unpaid');
    await page.getByRole('button', { name: 'Cancel order' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: /Cancel order #\d+\?/ })).toBeVisible();
    await dialog.getByLabel('Reason (optional)').fill('Customer asked');
    await dialog.getByRole('button', { name: 'Cancel order' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(/Order #\d+ cancelled\./)).toBeVisible();
    await expect(page.getByRole('list', { name: 'Order history' })).toContainText('Reason: Customer asked');
    await expect(page.getByRole('button', { name: 'Cancel order' })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Fulfill' })).toBeHidden();
  });

  test('a viewer sees no action buttons, only who can do what', async ({ signedIn: page, isMobile }) => {
    await previewAs(page, 'Viewer');
    await openFirst(page, isMobile, 'Unfulfilled');
    await expect(page.getByRole('button', { name: 'Fulfill' })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Refund' })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Cancel order' })).toBeHidden();
    await expect(page.getByText('Only Owners, Admins and Staff can fulfill or cancel orders.')).toBeVisible();
    await expect(page.getByText('Only Owners and Admins can refund orders.')).toBeVisible();

    // No bulk fulfilment either.
    await page.getByRole('link', { name: 'Back to orders' }).click();
    await rows(page, isMobile).first().getByRole('checkbox').check();
    await expect(page.getByRole('button', { name: 'Mark as fulfilled' })).toBeHidden();
  });

  test('staff can fulfil but not refund', async ({ signedIn: page, isMobile }) => {
    await previewAs(page, 'Staff');
    await openFirst(page, isMobile, 'Unfulfilled');
    await expect(page.getByRole('button', { name: 'Fulfill' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Refund' })).toBeHidden();
    await expect(page.getByText('Only Owners and Admins can refund orders.')).toBeVisible();
  });

  test('an unknown order shows "Order not found"', async ({ signedIn: page }) => {
    await page.goto('/orders/ord_0');
    await expect(page.getByRole('heading', { name: 'Order not found' })).toBeVisible();
    await page.getByRole('link', { name: 'Go to orders' }).click();
    await expect(page).toHaveURL(/\/orders$/);
  });

  test('shows cards on phones and tables on desktop, without horizontal scroll', async ({ signedIn: page, isMobile }) => {
    if (isMobile) {
      await expect(page.getByRole('list', { name: 'Orders' })).toBeVisible();
      await expect(page.locator('table')).toBeHidden();
    } else {
      await expect(page.locator('table')).toBeVisible();
      await expect(page.getByRole('list', { name: 'Orders' })).toBeHidden();
    }
    for (const path of ['/orders', (await rows(page, isMobile).first().getByRole('link').first().getAttribute('href'))!]) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      await expect(page.locator('app-icon').first()).toBeAttached();
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth, path).toBeLessThanOrEqual(page.viewportSize()!.width);
    }
  });
});
