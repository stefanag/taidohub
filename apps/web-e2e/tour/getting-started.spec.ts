import { expectAccessible } from '../fixtures/a11y.js';
import { Api } from '../fixtures/api.js';
import { API_URL, storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';

/**
 * The getting-started tour, as a student: offered once, walked to the end,
 * recorded, not offered again, and restartable from the user menu. Then a
 * role tour, as a sysadmin: offered one per page load after getting started,
 * and walked through the system pages. Runs in its own project after the
 * other tests (see playwright.config.ts); one file, so the flag stays on
 * until every tour test has run.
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
    if (index === 1) {
      await card.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
      await expectAccessible(page, testInfo, 'tour step');
    }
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

test.describe('role tours, as a sysadmin', () => {
  test.use({ storageState: storageState.sysadmin });

  const SYSTEM_STEPS: [title: string, path?: RegExp][] = [
    ['The system pages'],
    ['Your system group'],
    ['Users', /\/admin\/users$/],
    ['Organisations', /\/admin\/organisations$/],
    ['Feature flags', /\/admin\/feature-flags$/],
    ['Audit log', /\/admin\/audit-log$/],
    ['System documentation', /\/admin\/system-docs$/],
    ['That is all'],
  ];

  test('offers one tour per page load, and walks the system tour', async ({ page }, testInfo) => {
    const offer = page.getByTestId('tour-offer');
    await page.goto('/dashboard');
    await expect(offer).toHaveAttribute('data-tour-id', 'getting-started');
    await offer.getByRole('button', { name: 'Not now' }).click();
    await expect(offer).toBeHidden();

    // Sidebar order: the federation group comes before the system group.
    await page.reload();
    await expect(offer).toHaveAttribute('data-tour-id', 'federation');
    await offer.getByRole('button', { name: 'Not now' }).click();

    await page.reload();
    await expect(offer).toHaveAttribute('data-tour-id', 'system');
    await expect(page.getByRole('dialog', { name: 'A tour of the system pages?' })).toBeVisible();
    await offer.getByRole('button', { name: 'Yes, show me' }).click();

    const card = page.locator('.driver-popover');
    for (const [index, [title, path]] of SYSTEM_STEPS.entries()) {
      await expect(card.locator('.driver-popover-title')).toHaveText(title);
      await expect(card).toContainText(`Step ${index + 1} of ${SYSTEM_STEPS.length}`);
      if (path) await expect(page).toHaveURL(path);
      if (title === 'Users') {
        // The card fades in; checked mid-fade its colours fail the contrast rule.
        await card.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
        await expectAccessible(page, testInfo, 'role tour step');
      }
      const last = index === SYSTEM_STEPS.length - 1;
      await card.getByRole('button', { name: last ? 'Done' : 'Next' }).click();
    }
    await expect(card).toBeHidden();

    const saved = await page.request.get(`${API_URL}/api/me/tours`);
    const outcomes = (await saved.json()) as { tourId: string; status: string }[];
    expect(outcomes.map((t) => [t.tourId, t.status]).sort()).toEqual([
      ['federation', 'dismissed'],
      ['getting-started', 'dismissed'],
      ['system', 'completed'],
    ]);

    // The system documentation renders its own h1s, so wait for the page's.
    await page.reload();
    await expect(page.locator('[data-tour="page-system-docs"]')).toBeVisible();
    await expect(offer).toBeHidden();
  });

  test('lists the role tours in the user menu', async ({ page }) => {
    await page.goto('/dashboard');
    await page.locator('[data-tour="user-menu"]').click();
    await page.getByRole('menuitem', { name: 'Tour' }).click();
    await page.getByRole('menuitem', { name: 'Federation' }).click();
    const card = page.locator('.driver-popover');
    await expect(card.locator('.driver-popover-title')).toHaveText('Your federation');
    await card.getByRole('button', { name: 'Close the tour' }).click();
    await expect(card).toBeHidden();
  });
});
