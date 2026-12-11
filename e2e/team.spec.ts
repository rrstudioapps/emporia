import { Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** Switches the whole app to another role from the account menu (mock API only). */
async function previewAs(page: Page, role: 'Owner' | 'Admin' | 'Staff' | 'Viewer'): Promise<void> {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitemradio', { name: new RegExp(`^${role}`) }).click();
}

const members = (page: Page, isMobile: boolean) =>
  isMobile ? page.getByRole('list', { name: 'Team members' }).getByRole('listitem') : page.locator('tbody tr');

test.describe('team', () => {
  test.beforeEach(async ({ signedIn: page }) => {
    await page.goto('/settings/team');
    await expect(page.getByText('8 people')).toBeVisible();
  });

  test('lists members and pending invitations', async ({ signedIn: page, isMobile }) => {
    await expect(members(page, isMobile)).toHaveCount(6);
    await expect(members(page, isMobile).first()).toContainText('You');
    const invites = page.getByRole('list', { name: 'Pending invitations' });
    await expect(invites.getByRole('listitem')).toHaveCount(2);
    await expect(invites.getByText('Expired')).toBeVisible();
  });

  test('invites a member and refuses duplicates', async ({ signedIn: page }) => {
    await page.getByRole('button', { name: 'Invite members' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Email').fill('new.analyst@emporia.app');
    await dialog.getByLabel('Role').selectOption('viewer');
    await dialog.getByRole('button', { name: 'Send invitation' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText('Invitation sent to new.analyst@emporia.app.')).toBeVisible();
    await expect(page.getByText('9 people')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Pending invitations' })).toContainText('new.analyst@emporia.app');

    await page.getByRole('button', { name: 'Invite members' }).click();
    await dialog.getByLabel('Email').fill('priya.raman@emporia.app');
    await dialog.getByRole('button', { name: 'Send invitation' }).click();
    await expect(dialog.getByText('This person is already a member of the team.')).toBeVisible();
  });

  test('changes a role and keeps it after reload', async ({ signedIn: page, isMobile }) => {
    test.skip(isMobile, 'Same controls as desktop');
    await page.getByRole('combobox', { name: 'Role for Sofia Marchetti' }).selectOption('admin');
    await expect(page.getByText('Sofia Marchetti is now Admin.')).toBeVisible();
    await page.reload();
    await expect(page.getByRole('combobox', { name: 'Role for Sofia Marchetti' })).toHaveValue('admin');
    // The owner and yourself have no role control.
    await expect(page.getByRole('combobox', { name: 'Role for Alex Morgan' })).toHaveCount(0);
  });

  test('removes a member after confirmation', async ({ signedIn: page, isMobile }) => {
    await page.getByRole('button', { name: 'Remove Lukas Weber' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Remove member' }).click();
    await expect(page.getByText('Lukas Weber was removed from the team.')).toBeVisible();
    await expect(members(page, isMobile)).toHaveCount(5);
    await expect(page.getByText('7 people')).toBeVisible();
  });

  test('resends and revokes invitations', async ({ signedIn: page }) => {
    await page.getByRole('button', { name: 'Resend invitation to emma.novak@emporia.app' }).click();
    await expect(page.getByText('Invitation resent to emma.novak@emporia.app.')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Pending invitations' }).getByText('Expired')).toHaveCount(0);

    await page.getByRole('button', { name: 'Revoke invitation to jordan.lee@emporia.app' }).click();
    await expect(page.getByText('Invitation to jordan.lee@emporia.app revoked.')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Pending invitations' }).getByRole('listitem')).toHaveCount(1);
  });
});

test.describe('roles', () => {
  test('a Viewer cannot change data', async ({ signedIn: page, isMobile }) => {
    await previewAs(page, 'Viewer');
    await expect(page.getByText(/Previewing as Viewer/)).toBeVisible();

    if (!isMobile) {
      const nav = page.getByRole('navigation', { name: 'Main navigation' });
      await expect(nav.getByRole('link', { name: 'Overview' })).toBeVisible();
    }

    await page.goto('/settings/team');
    await expect(page.getByText('Only Owners and Admins can invite or change members.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Invite members' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(0);

    // Back to the real role from the banner.
    await page.getByRole('button', { name: 'Back to Owner' }).click();
    await expect(page.getByText(/Previewing as/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Invite members' })).toBeVisible();
  });

  test('an Admin manages the team but never the owner', async ({ signedIn: page, isMobile }) => {
    test.skip(isMobile, 'Covered by the Viewer test on phones');
    await previewAs(page, 'Admin');
    await page.goto('/settings/team');
    await expect(page.getByRole('button', { name: 'Invite members' })).toBeVisible();
    // Admins manage the team but never the owner.
    await expect(page.getByRole('button', { name: 'Remove Alex Morgan' })).toHaveCount(0);
  });

  test('the role preview survives a reload', async ({ signedIn: page, isMobile }) => {
    test.skip(isMobile, 'Covered on desktop');
    await previewAs(page, 'Staff');
    await page.reload();
    await expect(page.getByText(/Previewing as Staff/)).toBeVisible();
  });
});
