import { expectAccessible } from '../fixtures/a11y.js';
import { storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';

/**
 * The help: the public help pages, readable without signing in, and the
 * help panel in the app, which opens the article for the page you are on.
 * The `help` flag is switched on in setup/auth.setup.ts.
 */
test.describe('signed out', () => {
  test('reads the help without signing in, and searches it', async ({ page }, testInfo) => {
    await page.goto('/login');
    await page.getByRole('link', { name: 'Help' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Help' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'My training' })).toBeVisible();
    await expectAccessible(page, testInfo, '/help');

    await page.getByLabel('Search the help').fill('flashcards');
    await page.getByRole('link', { name: 'Self-test' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Self-test' })).toBeVisible();
    await expect(page.getByText('Nothing is saved')).toBeVisible();
    await expectAccessible(page, testInfo, '/help/self-test');
  });
});

test.describe('as student', () => {
  test.use({ storageState: storageState.student });

  test('opens the help for the page in the panel, and all articles from it', async ({
    page,
  }, testInfo) => {
    await page.goto('/progression');
    await expect(page.getByRole('heading', { level: 1, name: 'Progression' })).toBeVisible();

    await page.getByRole('button', { name: 'Help', exact: true }).click();
    const panel = page.getByTestId('help-panel');
    await expect(panel.getByRole('heading', { name: 'Progression' })).toBeVisible();
    await expect(panel.getByText('Pick 2 of 5')).toBeVisible();
    await expectAccessible(page, testInfo, 'help panel');

    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();

    await page.getByRole('button', { name: 'Help', exact: true }).click();
    await panel.getByRole('link', { name: 'All help articles' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Help' })).toBeVisible();
  });
});
