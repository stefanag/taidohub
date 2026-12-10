import { expectAccessible } from '../fixtures/a11y.js';
import { storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';

/**
 * Grading checklists (plan 2026-12-10, phase 1): a taidoka opens the blank
 * checklists from the gradings page and reads a check point's explanation,
 * with its photos. The Swedish labels and the English fallback are covered
 * by the page's unit test, since the user's saved language would leak into
 * other tests.
 */
test.use({ storageState: storageState.student });

test('a taidoka reads a check point’s explanation on a blank checklist', async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
  await page.goto('/gradings');
  await page.getByRole('link', { name: 'Grading checklists' }).click();
  await expect(page.getByRole('heading', { name: 'Grading checklists', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'IV Sōtai gihō' })).toBeVisible();

  await page.getByRole('link', { name: '-mei hokei' }).click();
  await expect(page.getByRole('heading', { name: 'VI Taiki kyūhō' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'IV Sōtai gihō' })).toHaveCount(0);
  await expectAccessible(page, testInfo, 'checklist');

  await page.locator('[data-checkpoint="taiki.kyuho.taiki_getan"]').click();
  const sheet = page.getByTestId('explanation-sheet');
  await expect(sheet.getByTestId('explanation-text')).toContainText('lower abdomen (getan)');
  const photo = sheet.getByRole('img', { name: 'Photo 2 – Good' });
  await expect(photo).toBeVisible();
  expect(await photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expectAccessible(page, testInfo, 'explanation');
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
});
