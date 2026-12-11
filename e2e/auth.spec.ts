import { DEMO, expect, signIn, test } from './fixtures';

test.describe('authentication', () => {
  test('anonymous visitors are sent to login and back after signing in', async ({ page }) => {
    await page.goto('/settings/security');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fsettings%2Fsecurity$/);

    await page.getByRole('button', { name: 'Fill in' }).click();
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/settings\/security$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  });

  test('shows an error for wrong credentials', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill(DEMO.email);
    await page.getByLabel('Password', { exact: true }).fill('wrong-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toContainText('Invalid email or password');
  });

  test('validates the login form before submitting', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('Email is required')).toBeVisible();
    await expect(page.getByText('Password is required')).toBeVisible();
  });

  test('signs out from the user menu', async ({ page }) => {
    await signIn(page);
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto('/overview');
    await expect(page).toHaveURL(/\/login/);
  });

  test('sign up leads to onboarding and then the dashboard', async ({ page }) => {
    const email = `e2e-${Date.now()}@example.test`;
    await page.goto('/register');
    await page.getByLabel('Full name').fill('Robin Vega');
    await page.getByLabel('Company').fill('Vega Goods');
    await page.getByLabel('Work email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('Str0ng-pass!');
    await page.getByLabel('Confirm password').fill('Str0ng-pass!');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page).toHaveURL(/\/onboarding$/);
    await expect(page.getByLabel('Workspace name')).toHaveValue('Vega Goods');
    await page.getByRole('button', { name: '11-50' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: /Sales reporting/ }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('radio', { name: /CSV import/ }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByLabel('Teammate email 1').fill('alex@vega.test');
    await page.getByRole('button', { name: 'Send invites & finish' }).click();

    await expect(page.getByRole('heading', { name: 'Vega Goods is ready' })).toBeVisible();
    await expect(page.getByText('1 invite is on the way')).toBeVisible();
    await page.getByRole('button', { name: 'Go to dashboard' }).click();
    await expect(page).toHaveURL(/\/overview$/);
  });

  test('onboarding can be skipped', async ({ page }) => {
    await signIn(page);
    await page.goto('/onboarding');
    await page.getByRole('button', { name: 'Skip for now' }).click();
    await expect(page).toHaveURL(/\/overview$/);
  });

  test('resets a forgotten password', async ({ page }) => {
    const email = `reset-${Date.now()}@example.test`;
    await page.goto('/register');
    await page.getByLabel('Full name').fill('Kai Ito');
    await page.getByLabel('Company').fill('Ito & Co');
    await page.getByLabel('Work email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('first-password');
    await page.getByLabel('Confirm password').fill('first-password');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.getByRole('button', { name: 'Skip for now' }).click();
    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();

    await page.getByRole('link', { name: 'Forgot password?' }).click();
    // The login page also has an "Email" field: wait for the lazy page to replace it.
    await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible();
    await page.getByLabel('Email').fill(email);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('heading', { name: 'Check your inbox' })).toBeVisible();
    await page.getByRole('link', { name: 'Open the reset link' }).click();

    await page.getByLabel('New password', { exact: true }).fill('second-password');
    await page.getByLabel('Confirm new password').fill('different');
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page.getByText('Passwords do not match')).toBeVisible();

    await page.getByLabel('Confirm new password').fill('second-password');
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page.getByRole('heading', { name: 'Password updated' })).toBeVisible();
    await page.getByRole('link', { name: 'Continue to sign in' }).click();

    await signIn(page, email, 'second-password');
  });

  test('rejects an invalid reset link', async ({ page }) => {
    await page.goto('/reset-password?token=not-a-real-token');
    await page.getByLabel('New password', { exact: true }).fill('whatever-123');
    await page.getByLabel('Confirm new password').fill('whatever-123');
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page.getByRole('alert')).toContainText('invalid or has expired');
  });
});
