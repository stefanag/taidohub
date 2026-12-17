import { storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';

/**
 * The pattern pages (hokei and sequences), list and cards, against the
 * seeded catalogue: filters combine as "any within a group, all groups
 * together", the filter and the view live in the URL, a student sets their
 * progress from the card, and an administrator reaches a pattern from its
 * icon buttons.
 */
const PATTERN = 'Sentai no hokei';

test.describe('the pattern catalogue, as a student', () => {
  test.use({ storageState: storageState.student });

  test('filters combine within and across groups, and stay in the URL with the view', async ({
    page,
  }) => {
    await page.goto('/patterns');
    await expect(page.getByRole('heading', { name: 'Patterns', level: 1 })).toBeVisible();
    await expect(page.getByTestId('pattern-card').first()).toBeVisible();

    const filters = page.getByRole('region', { name: 'Filter' });
    await filters.getByRole('button', { name: /^Hokei \(kata\) \d+ patterns?$/ }).click();
    await filters.getByRole('button', { name: /^Yo \(yang\) \d+ patterns?$/ }).click();
    await filters.getByRole('button', { name: /^Mei \(life\) \d+ patterns?$/ }).click();
    await expect(page).toHaveURL(/type=hokei/);
    await expect(page).toHaveURL(/subtype=yo(%2C|,)mei/);
    await expect(filters.getByRole('status')).toContainText(
      'Hokei (kata) and (Yo (yang) or Mei (life))',
    );

    const cards = page.getByTestId('pattern-card');
    await expect(cards.filter({ hasText: PATTERN })).toHaveCount(1);
    for (const card of await cards.all()) {
      await expect(card).toContainText('Hokei (kata)');
      await expect(card).toContainText(/Yo \(yang\)|Mei \(life\)/);
    }

    await page.getByRole('button', { name: 'List' }).click();
    await expect(page).toHaveURL(/view=list/);
    await page.reload();
    await expect(page.getByTestId('pattern-row').filter({ hasText: PATTERN })).toHaveCount(1);
    await expect(page.getByTestId('pattern-card')).toHaveCount(0);

    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page).not.toHaveURL(/subtype=/);
  });

  test('sets their progress on a pattern from its card', async ({ page }) => {
    const url = `/patterns?q=${encodeURIComponent(PATTERN)}`;
    await page.goto(url);
    const card = page.getByTestId('pattern-card').filter({ hasText: PATTERN });
    const pill = card.getByRole('button', { name: new RegExp(`^Progress on ${PATTERN}: `) });
    const before = (await pill.getAttribute('aria-label'))!.match(/: (.+)\. Change$/)![1]!;
    const target = before === 'Competent' ? 'Learning' : 'Competent';

    try {
      await pill.click();
      await page.getByRole('menuitemradio', { name: target }).click();
      await expect(pill).toHaveAccessibleName(`Progress on ${PATTERN}: ${target}. Change`);
      await page.reload();
      await expect(pill).toHaveAccessibleName(`Progress on ${PATTERN}: ${target}. Change`);

      await card.getByRole('button', { name: `Notes on ${PATTERN}` }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
    } finally {
      await page.goto(url);
      await pill.click();
      await page.getByRole('menuitemradio', { name: before }).click();
      await expect(pill).toHaveAccessibleName(`Progress on ${PATTERN}: ${before}. Change`);
    }
  });
});

test.describe('the pattern catalogue, as a system administrator', () => {
  test.use({ storageState: storageState.sysadmin });

  test('reaches a pattern from its icon buttons', async ({ page }) => {
    await page.goto('/admin/patterns');
    await page.getByLabel('Search pattern').fill(PATTERN);
    await expect(page).toHaveURL(/q=Sentai/);
    const card = page.getByTestId('pattern-card').filter({ hasText: PATTERN });
    await expect(card).toHaveCount(1);
    await expect(card.getByRole('button', { name: `Delete ${PATTERN}` })).toBeVisible();

    await card.getByRole('button', { name: `Edit ${PATTERN}` }).click();
    await expect(page).toHaveURL(/\/admin\/patterns\/[0-9a-f-]{36}\/edit$/);

    await page.goBack();
    await page
      .getByTestId('pattern-card')
      .filter({ hasText: PATTERN })
      .getByRole('button', { name: `Show ${PATTERN}` })
      .click();
    await expect(page).toHaveURL(/\/admin\/patterns\/[0-9a-f-]{36}$/);
  });
});
