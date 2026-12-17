import { emailLink } from '../fixtures/email.js';
import { storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';
import { unique, world } from '../fixtures/world.js';

/**
 * Self-registration (plan 2026-11-22) and club join requests (2026-11-26):
 * someone without a club registers, confirms their address from the e-mail,
 * asks to join the test club, and the club's instructor approves.
 *
 * Registration allows five attempts per IP address an hour, so the suite
 * registers once per run; restart the backend to reset it when rerunning
 * locally.
 */
test('a new practitioner registers, confirms the address and joins a club', async ({
  page,
  browser,
}) => {
  const id = unique();
  const name = `E2E Registrant ${id}`;
  const email = `e2e-registrant-${id}@example.com`;
  const password = `e2e-${id}-password`;

  await test.step('register', async () => {
    await page.goto('/register');
    await page.getByLabel('Name').fill(name);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Confirm password').fill(password);
    await page.getByLabel('Date of birth').fill('2000-01-15');
    // The federations load after the form renders; choose once the list is there.
    const federation = page.getByLabel('National federation');
    await expect(
      federation.getByRole('option', { name: world().federation.nameEn }),
    ).toBeAttached();
    await federation.selectOption({ label: world().federation.nameEn });
    await expect(federation).toHaveValue(world().federation.id);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('status')).toContainText('Check your inbox');
  });

  await test.step('confirm the address from the e-mail', async () => {
    await page.goto(await emailLink('email-verification', email));
    await expect(page.getByRole('heading', { name: 'Email confirmed' })).toBeVisible();
    await page.getByRole('link', { name: 'Continue to TaidoHub' }).click();
    await expect(page.getByRole('note')).toContainText('You are not in a club');
  });

  await test.step('ask to join the test club', async () => {
    const club = world().club;
    await page.getByRole('button', { name: 'Ask to join a club' }).click();
    const dialog = page.getByRole('dialog', { name: 'Join a club' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('combobox', { name: 'Club' }).click();
    await page.getByRole('option', { name: `${club.nameEn} (${club.shortCode})` }).click();
    await dialog.getByLabel('Message to the club (optional)').fill('I train on Tuesdays.');
    await dialog.getByRole('button', { name: 'Send request' }).click();
    await expect(dialog.getByTestId('join-club-pending')).toContainText(club.nameEn);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'View your request' })).toBeVisible();
  });

  await test.step("the club's instructor approves", async () => {
    const instructor = await browser.newContext({ storageState: storageState.instructor });
    await instructor.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
    const review = await instructor.newPage();
    await review.goto('/dashboard');
    // The request is counted under "Needs attention" and decided right there.
    await expect(review.getByRole('heading', { name: 'Needs attention' })).toBeVisible();
    await expect(review.getByTestId('attention-joinRequests')).toContainText('Membership requests');
    const request = review.getByRole('listitem').filter({ hasText: name });
    await expect(request).toContainText('I train on Tuesdays.');
    await request.getByRole('button', { name: 'Approve' }).click();
    await expect(request).toHaveCount(0);
    await instructor.close();
  });

  await test.step('the practitioner is now in the club', async () => {
    await page.reload();
    await expect(page.getByRole('heading', { name: /welcome back/, level: 1 })).toBeVisible();
    await expect(page.getByRole('note').filter({ hasText: 'You are not in a club' })).toHaveCount(
      0,
    );
    await expect(page.getByRole('button', { name: 'Send request' })).toHaveCount(0);
  });
});
