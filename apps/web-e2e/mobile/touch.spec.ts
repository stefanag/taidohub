import { storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';

/**
 * Stage 1 of the mobile plan: on a phone a dialog opens as a bottom sheet,
 * full width at the foot of the screen, with 44 px buttons and close button
 * and 16 px fields. Nothing is deleted: the dialog is cancelled.
 */
test.use({ storageState: storageState.student });

test('a dialog is a bottom sheet with touch-sized controls', async ({ page }) => {
  // Profile fits a 320 px screen, so the sheet's width is the screen's.
  await page.goto('/profile');
  const open = page.getByRole('button', { name: 'Delete my account' });
  expect((await open.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await open.click();

  const dialog = page.getByRole('dialog', { name: 'Delete your account?' });
  await expect(dialog).toBeVisible();
  const viewport = page.viewportSize()!;
  await expect
    .poll(async () => {
      const box = (await dialog.boundingBox())!;
      return { x: box.x, width: box.width, bottom: Math.round(box.y + box.height) };
    })
    .toEqual({ x: 0, width: viewport.width, bottom: viewport.height });

  const close = (await dialog.getByRole('button', { name: 'Close' }).boundingBox())!;
  expect(close.width).toBeGreaterThanOrEqual(44);
  expect(close.height).toBeGreaterThanOrEqual(44);
  await expect(dialog.getByLabel('Password')).toHaveCSS('font-size', '16px');

  await expect(dialog.getByRole('button', { name: 'Delete permanently' })).toBeInViewport();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
});

test.describe('on a tablet', () => {
  test.use({ viewport: { width: 810, height: 1080 } });

  test('the sidebar starts folded to its icons and unfolds from the top bar', async ({ page }) => {
    await page.goto('/dashboard');
    const sidebar = page.locator('div[data-side="left"][data-state]');
    await expect(sidebar).toHaveAttribute('data-state', 'collapsed');
    await page
      .locator('main')
      .first()
      .getByRole('button', { name: 'Show or hide the menu' })
      .click();
    await expect(sidebar).toHaveAttribute('data-state', 'expanded');
  });
});

test.describe('long forms and lists', () => {
  test.use({ storageState: storageState.sysadmin });

  test("a long form's buttons stay at the foot of the screen", async ({ page }) => {
    await page.goto('/admin/techniques/new');
    const actions = page.locator('[data-slot="form-actions"]');
    await expect(actions).toBeVisible();
    // The form is taller than the screen, yet its buttons are on it.
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThan(
      page.viewportSize()!.height,
    );
    await expect(actions.getByRole('button', { name: 'Cancel' })).toBeInViewport();
    const box = (await actions.boundingBox())!;
    expect(Math.round(box.y + box.height)).toBe(page.viewportSize()!.height);
  });

  test("the help list's links are 44 px tap targets", async ({ page }) => {
    await page.goto('/help');
    const link = page.getByRole('link', { name: 'Getting started' }).first();
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });
});
