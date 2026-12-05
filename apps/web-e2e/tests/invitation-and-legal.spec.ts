import { Api } from '../fixtures/api.js';
import { emailLink } from '../fixtures/email.js';
import { storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';
import { unique } from '../fixtures/world.js';

/**
 * Invitations and legal texts (plan 2026-11-21): a sysadmin publishes the
 * platform terms and invites someone; the invitee must accept the terms on
 * the set-password page before the account is created. The published terms
 * are also readable without signing in.
 */
// The second test reads the terms the first one published.
test.describe.configure({ mode: 'serial' });

const id = unique();
const termsTitle = `E2E platform terms ${id}`;

test('an invitee accepts the published terms while setting a password', async ({ browser }) => {
  const email = `e2e-invitee-${id}@example.com`;

  const api = await Api.as(storageState.sysadmin);
  await api.publishLegalText(null, 'terms', termsTitle, `Terms text ${id}.`);
  await api.dispose();

  await test.step('a sysadmin sends the invitation', async () => {
    const admin = await browser.newContext({ storageState: storageState.sysadmin });
    await admin.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
    const page = await admin.newPage();
    await page.goto('/admin/users');
    await page.getByRole('button', { name: 'Invite user' }).click();
    const dialog = page.getByRole('dialog', { name: 'Invite a new user' });
    await dialog.getByLabel('Email').fill(email);
    await dialog.getByLabel('Name (optional)').fill(`E2E Invitee ${id}`);
    await dialog.getByRole('button', { name: 'Send invite' }).click();
    await expect(dialog).toBeHidden();
    await admin.close();
  });

  await test.step('the invitee must accept the terms to set a password', async () => {
    const invitee = await browser.newContext();
    await invitee.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
    const page = await invitee.newPage();
    await page.goto(await emailLink('invite', email));

    await expect(page.getByRole('heading', { name: 'Set your password' })).toBeVisible();
    await expect(page.getByRole('link', { name: termsTitle })).toHaveAttribute(
      'href',
      '/legal/platform/terms',
    );
    await page.getByLabel('Password', { exact: true }).fill(`e2e-${id}-password`);
    await page.getByLabel('Confirm password').fill(`e2e-${id}-password`);

    await page.getByRole('button', { name: 'Set password' }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page).toHaveURL(/\/set-password/);

    await page.getByRole('checkbox', { name: 'I accept the terms of use' }).check();
    await page.getByRole('button', { name: 'Set password' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await invitee.close();
  });
});

test('the published platform terms are readable without signing in', async ({ page }) => {
  await page.goto('/legal/platform/terms');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(termsTitle);
});
