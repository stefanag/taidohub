import { storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';
import { world } from '../fixtures/world.js';

test.describe('dashboard', () => {
  test.describe('as student', () => {
    test.use({ storageState: storageState.student });

    test('greets the student and shows their status and a quote', async ({ page }) => {
      await page.goto('/dashboard');
      const firstName = world().users.student.name.split(' ')[0]!;
      await expect(
        page.getByRole('heading', { name: `Hi ${firstName}, welcome back`, level: 1 }),
      ).toBeVisible();

      const status = page.getByTestId('rank-status-card');
      await expect(status).toBeVisible();
      await expect(status.getByText('Current rank')).toBeVisible();
      // Either the rank with its picture (or drawn belt), or the way to add one.
      await expect(
        status
          .getByTestId('current-rank-name')
          .or(status.getByRole('link', { name: 'Add your gradings' })),
      ).toBeVisible();

      // The club's quote, or a standard one when the club has none in English.
      const quote = page.getByTestId('quote-card');
      await expect(quote).toBeVisible();
      await expect(quote.getByText(/^(From your club|Quote of the day)$/)).toBeVisible();
      await expect(quote.getByRole('button', { name: 'New quote' })).toBeEnabled();

      await expect(page.getByRole('heading', { name: 'My training' })).toBeVisible();
    });

    test('shows a student nothing to handle', async ({ page }) => {
      await page.goto('/dashboard');
      await expect(page.getByTestId('rank-status-card')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Needs attention' })).toHaveCount(0);
    });
  });
});
