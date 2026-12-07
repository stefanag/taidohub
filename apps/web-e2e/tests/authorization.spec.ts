import { storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';
import { world } from '../fixtures/world.js';

/** What each role can reach in the interface; the API's own checks are in the backend e2e. */
test.describe('a student', () => {
  test.use({ storageState: storageState.student });

  test('is sent back to the dashboard from admin pages', async ({ page }) => {
    // The routes that guard themselves; other admin pages show only what the API allows.
    for (const path of [
      '/admin/users',
      '/admin/organisations',
      '/admin/feature-flags',
      '/admin/system-docs',
    ]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/dashboard$/);
    }
  });

  test('sees no administration links', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Users' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Students' })).toHaveCount(0);
  });
});

test.describe('an instructor', () => {
  test.use({ storageState: storageState.instructor });

  test("sees their own club's students and nobody else's", async ({ page }) => {
    const { student, outsider } = world().users;
    await page.goto('/students');
    await expect(page.getByRole('row').filter({ hasText: student.email })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: outsider.email })).toHaveCount(0);
  });
});
