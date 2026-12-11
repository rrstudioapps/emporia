import { expect, test } from './fixtures';

// 1×1 red PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
  'base64',
);

test.describe('settings', () => {
  test('uploads and removes a profile photo', async ({ signedIn: page }) => {
    await page.goto('/settings/profile');
    const account = page.getByRole('button', { name: 'Account menu' });
    await expect(account.locator('img')).toHaveCount(0);

    await page.getByText('Upload photo').locator('input[type=file]').setInputFiles({
      name: 'me.png',
      mimeType: 'image/png',
      buffer: PNG,
    });
    await expect(page.getByText('Profile photo updated.')).toBeVisible();
    await expect(account.locator('img')).toHaveAttribute('src', /^data:image\/jpeg/);

    await page.getByRole('button', { name: 'Remove' }).click();
    await expect(account.locator('img')).toHaveCount(0);
  });

  test('rejects unsupported files', async ({ signedIn: page }) => {
    await page.goto('/settings/profile');
    await page.getByText('Upload photo').locator('input[type=file]').setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('hello'),
    });
    await expect(page.getByText('Choose a PNG, JPG or WebP image.')).toBeVisible();
  });
});
