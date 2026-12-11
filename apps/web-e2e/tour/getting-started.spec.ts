import { expectAccessible } from '../fixtures/a11y.js';
import { Api } from '../fixtures/api.js';
import { API_URL, storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';

/**
 * The getting-started tour, as a student: offered once, walked to the end,
 * recorded, not offered again, and restartable from the user menu. Runs in
 * its own project after the other tests (see playwright.config.ts).
 */
const STEPS = [
  'Welcome to TaidoHub',
  'The menu',
  'Dashboard',
  'Progression',
  'Gradings',
  'Help',
  'Your menu',
  'That is all',
];

test.describe.configure({ mode: 'serial' });
test.use({ storageState: storageState.student });

test.beforeAll(async () => {
  const api = await Api.as(storageState.sysadmin);
  try {
    await api.setFeatureFlag('guided-tour', true);
  } finally {
    await api.dispose();
  }
});

test.afterAll(async () => {
  const api = await Api.as(storageState.sysadmin);
  try {
    await api.setFeatureFlag('guided-tour', false);
  } finally {
    await api.dispose();
  }
});

test('offers the tour once and walks it to the end', async ({ page }, testInfo) => {
  await page.goto('/dashboard');
  const offer = page.getByRole('dialog', { name: 'Would you like a short tour?' });
  await expect(offer).toBeVisible();
  await offer.getByRole('button', { name: 'Yes, show me' }).click();

  const card = page.locator('.driver-popover');
  for (const [index, title] of STEPS.entries()) {
    await expect(card.locator('.driver-popover-title')).toHaveText(title);
    await expect(card).toContainText(`Step ${index + 1} of ${STEPS.length}`);
    if (index === 1) await expectAccessible(page, testInfo, 'tour step');
    if (title === 'Progression') await expect(page).toHaveURL(/\/progression$/);
    if (title === 'Gradings') await expect(page).toHaveURL(/\/gradings$/);
    await card.getByRole('button', { name: index === STEPS.length - 1 ? 'Done' : 'Next' }).click();
  }
  await expect(card).toBeHidden();

  const saved = await page.request.get(`${API_URL}/api/me/tours`);
  expect(await saved.json()).toEqual([
    expect.objectContaining({ tourId: 'getting-started', version: 1, status: 'completed' }),
  ]);

  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(offer).toBeHidden();
});

test('starts again from the user menu, and Escape ends it', async ({ page }) => {
  await page.goto('/dashboard');
  await page.locator('[data-tour="user-menu"]').click();
  await page.getByRole('menuitem', { name: 'Tour' }).click();

  const card = page.locator('.driver-popover');
  await expect(card.locator('.driver-popover-title')).toHaveText('Welcome to TaidoHub');
  // Focus moves into the card, so the keyboard drives the tour.
  await expect(card.getByRole('button', { name: 'Next' })).toBeFocused();
  // driver.js ignores keys while the first card fades in (about 400 ms).
  await expect(async () => {
    await page.keyboard.press('ArrowRight');
    await expect(card.locator('.driver-popover-title')).toHaveText('The menu', { timeout: 1000 });
  }).toPass({ timeout: 5000 });
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
});
