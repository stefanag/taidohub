import { sysadmin } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';

test.describe('signing in and out', () => {
  test('signs in with email and password and signs out again', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill(sysadmin.email);
    await page.getByLabel('Password').fill(sysadmin.password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();

    await expect(page).toHaveURL(/\/dashboard$/);

    await page.getByRole('button', { name: /Sysadmin/ }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();

    await expect(page).not.toHaveURL(/\/dashboard$/);
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('shows an error for a wrong password and stays on the login page', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill(sysadmin.email);
    await page.getByLabel('Password').fill('not-the-right-password');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();

    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('sends a signed-out visitor from a deep link to the login page', async ({ page }) => {
    await page.goto('/admin/users');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  });
});

test.describe('in Swedish', () => {
  test.use({ uiLanguage: 'sv' });

  test("shows the server's sign-in error in the chosen language", async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('E-post').fill(sysadmin.email);
    await page.getByLabel('Lösenord').fill('not-the-right-password');
    await page.getByRole('button', { name: 'Logga in', exact: true }).click();

    await expect(page.getByRole('alert')).toHaveText('Fel e-postadress eller lösenord.');
  });
});
