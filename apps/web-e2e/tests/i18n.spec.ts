import { storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';
import { world } from '../fixtures/world.js';

/**
 * Switching language from the user menu changes the interface and is saved
 * on the user, so it survives a reload. Uses its own user, since the choice
 * is stored server-side.
 *
 * The app saves the choice in the background, so each switch waits for the
 * save before going on: a reload that overtakes it would show the old
 * language. The test starts by choosing English, so a retry does not begin
 * in the language an earlier attempt saved.
 */
test.use({ storageState: storageState.linguist });

test('switching language changes the interface and is remembered', async ({ page }) => {
  const nav = page.getByRole('navigation').or(page.locator('[data-sidebar="sidebar"]')).first();
  const chooseLanguage = async (language: string) => {
    await page.getByRole('button', { name: new RegExp(world().users.linguist.name) }).click();
    await page.getByRole('menuitem', { name: /Language|Språk|Kieli/ }).click();
    const saved = page.waitForResponse(
      (res) => res.url().endsWith('/api/auth/update-user') && res.request().method() === 'POST',
    );
    await page.getByRole('menuitemradio', { name: language }).click();
    expect((await saved).ok()).toBe(true);
  };

  await page.goto('/dashboard');
  await chooseLanguage('English');
  await expect(nav.getByRole('link', { name: 'Training log' })).toBeVisible();

  await chooseLanguage('Svenska');
  await expect(nav.getByRole('link', { name: 'Träningsdagbok' })).toBeVisible();
  await page.reload();
  await expect(nav.getByRole('link', { name: 'Träningsdagbok' })).toBeVisible();

  await chooseLanguage('Suomi');
  await expect(nav.getByRole('link', { name: 'Harjoituspäiväkirja' })).toBeVisible();

  await chooseLanguage('English');
  await expect(nav.getByRole('link', { name: 'Training log' })).toBeVisible();
});
