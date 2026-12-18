import { storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';
import { world } from '../fixtures/world.js';

/**
 * The version of TaidoHub: a line at the bottom of the menu for everyone,
 * and "About TaidoHub" in the user menu with the app's and the server's
 * versions. The test stack is a local build, so both are `dev`.
 */
test.use({ storageState: storageState.student });

test('the menu shows the version, and "About TaidoHub" the app and server versions', async ({
  page,
}) => {
  await page.goto('/dashboard');
  await expect(page.getByTestId('app-version')).toHaveText('Version dev');

  // The user menu's button carries the user's name.
  await page.getByRole('button', { name: new RegExp(world().users.student.name) }).click();
  await page.getByRole('menuitem', { name: 'About TaidoHub' }).click();
  const dialog = page.getByRole('dialog', { name: 'About TaidoHub' });
  await expect(dialog.getByTestId('about-app-version')).toHaveText('dev');
  await expect(dialog.getByTestId('about-server-version')).toHaveText('dev');
  await expect(dialog).toContainText('Development');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});
