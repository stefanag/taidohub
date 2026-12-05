import { storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';
import { world } from '../fixtures/world.js';

/**
 * Switching language from the user menu changes the interface and is saved
 * on the user, so it survives a reload. Uses its own user, since the choice
 * is stored server-side.
 */
test.use({ storageState: storageState.linguist });

test('switching language changes the interface and is remembered', async ({ page }) => {
  const nav = page.getByRole('navigation').or(page.locator('[data-sidebar="sidebar"]')).first();
  const chooseLanguage = async (language: string) => {
    await page.getByRole('button', { name: new RegExp(world().users.linguist.name) }).click();
    await page.getByRole('menuitem', { name: /Language|Språk|Kieli/ }).click();
    await page.getByRole('menuitemradio', { name: language }).click();
  };

  await page.goto('/dashboard');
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
