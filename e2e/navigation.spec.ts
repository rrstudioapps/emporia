import { expect, test } from './fixtures';

const PAGES = [
  { label: 'Overview', path: '/overview' },
  { label: 'Orders', path: '/orders' },
  { label: 'Settings', path: '/settings' },
];

test.describe('navigation', () => {
  test('every sidebar entry opens its page', async ({ signedIn: page, isMobile }) => {
    for (const { label, path } of PAGES) {
      if (isMobile) await page.getByRole('button', { name: 'Open navigation' }).click();
      await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: label }).click();
      await expect(page).toHaveURL(new RegExp(`${path}(/|$)`));
      await expect(page.getByRole('heading', { level: 1 }).first()).toContainText(label === 'Settings' ? 'Settings' : label);
    }
  });

  test('unknown URLs show the 404 page inside the app', async ({ signedIn: page }) => {
    await page.goto('/this/does/not/exist');
    await expect(page.getByText('Error 404')).toBeVisible();
    await expect(page.getByText('/this/does/not/exist')).toBeVisible();
    await expect(page).toHaveTitle('Page not found · Emporia');

    await page.getByRole('link', { name: 'Back to overview' }).click();
    await expect(page).toHaveURL(/\/overview$/);
  });

  test('signed-in users opening an auth page land on the dashboard', async ({ signedIn: page }) => {
    await page.goto('/login');
    await expect(page).toHaveURL(/\/overview$/);
    await page.goto('/forgot-password');
    await expect(page).toHaveURL(/\/overview$/);
  });

  test('the page does not scroll horizontally', async ({ signedIn: page }) => {
    for (const { path } of PAGES) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      // Not innerWidth: on phones it grows with the content and would hide the overflow.
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth, path).toBeLessThanOrEqual(page.viewportSize()!.width);
    }
  });

  test('global search opens pages', async ({ signedIn: page, isMobile }) => {
    test.skip(isMobile, 'Keyboard shortcut is a desktop feature');
    await page.keyboard.press('Control+k');
    const search = page.getByRole('combobox');
    await search.fill('team');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/settings\/team$/);
  });

  test('notifications can be marked as read', async ({ signedIn: page }) => {
    await page.getByRole('button', { name: 'Notifications' }).click();
    const unread = page.getByRole('menuitem').filter({ hasText: 'Unread' });
    await expect(unread).toHaveCount(3);
    await page.getByRole('button', { name: 'Mark all as read' }).click();
    await expect(unread).toHaveCount(0);
  });

  test('the no-access page explains what happened', async ({ signedIn: page }) => {
    await page.goto('/no-access');
    await expect(page.getByRole('heading', { name: "You don't have access to this page" })).toBeVisible();
  });
});
