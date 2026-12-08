import { storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';

/**
 * The system documentation under Administration: the repository's documents
 * and the information model, whose diagrams CI renders before building the
 * frontend, as the deploy image does.
 */
test.describe('a sysadmin', () => {
  test.use({ storageState: storageState.sysadmin });

  test('reads the documentation and the information model with its diagrams', async ({ page }) => {
    await page.goto('/dashboard');
    await page.getByRole('link', { name: 'System documentation' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'System documentation' }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'TaidoHub' })).toBeVisible();

    const nav = page.getByRole('navigation', { name: 'Documents' });
    await nav.getByRole('link', { name: 'Information model' }).click();
    await expect(page).toHaveURL(/doc=docs(%2F|\/)information-model(%2F|\/)README\.md/);
    await expect(page.getByRole('heading', { level: 1, name: 'Information model' })).toBeVisible();

    // Every diagram is an image that loaded, not the PlantUML-source fallback.
    const diagrams = page.locator('article img');
    await expect(diagrams).toHaveCount(10);
    for (const img of await diagrams.all()) {
      await expect(img).toHaveJSProperty('complete', true);
      expect(await img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
    }
    await expect(page.getByText(/is not rendered in this build/)).toHaveCount(0);
  });

  test('follows a link from one document to another inside the app', async ({ page }) => {
    await page.goto('/admin/system-docs?doc=README.md');
    await page.getByRole('link', { name: 'docs/local-database.md' }).click();
    await expect(page).toHaveURL(/\/admin\/system-docs\?doc=docs/);
    await expect(
      page
        .getByRole('navigation', { name: 'Documents' })
        .getByRole('link', { name: 'Local database' }),
    ).toHaveAttribute('aria-current', 'page');
  });
});
