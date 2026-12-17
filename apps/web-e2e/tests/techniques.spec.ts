import { storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';

/**
 * The technique pages, list and cards, against the seeded catalogue:
 * filters combine as "any within a group, all groups together", the
 * filter and the view live in the URL, a student sets their progress from
 * the card, and an administrator reaches a technique from its icon buttons.
 */
const TECHNIQUE = 'Sentai kaijō geri';

test.describe('the technique catalogue, as a student', () => {
  test.use({ storageState: storageState.student });

  test('filters combine within and across groups, and stay in the URL with the view', async ({
    page,
  }) => {
    await page.goto('/techniques');
    await expect(page.getByRole('heading', { name: 'Techniques', level: 1 })).toBeVisible();
    await expect(page.getByTestId('technique-card').first()).toBeVisible();

    const filters = page.getByRole('region', { name: 'Filter' });
    await filters.getByRole('button', { name: /^Sentai \(spinning\) \d+ techniques?$/ }).click();
    await filters.getByRole('button', { name: /^Hentai \(falling\) \d+ techniques?$/ }).click();
    await filters.getByRole('button', { name: /^Kick \d+ techniques?$/ }).click();
    await expect(page).toHaveURL(/sotai=sentai(%2C|,)hentai/);
    await expect(page).toHaveURL(/attack=kick/);
    await expect(filters.getByRole('status')).toContainText(
      '(Sentai (spinning) or Hentai (falling)) and Kick',
    );

    const cards = page.getByTestId('technique-card');
    await expect(cards.filter({ hasText: TECHNIQUE })).toHaveCount(1);
    for (const card of await cards.all()) {
      await expect(card).toContainText('Kick');
      await expect(card).toContainText(/Sentai \(spinning\)|Hentai \(falling\)/);
    }

    await page.getByRole('button', { name: 'List' }).click();
    await expect(page).toHaveURL(/view=list/);
    await page.reload();
    await expect(page.getByTestId('technique-row').filter({ hasText: TECHNIQUE })).toHaveCount(1);
    await expect(page.getByTestId('technique-card')).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /^Kick \d+ techniques?$/ }),
    ).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page).not.toHaveURL(/sotai=/);
  });

  test('sets their progress on a technique from its card', async ({ page }) => {
    await page.goto(`/techniques?q=${encodeURIComponent(TECHNIQUE)}`);
    const card = page.getByTestId('technique-card').filter({ hasText: TECHNIQUE });
    const pill = card.getByRole('button', { name: new RegExp(`^Progress on ${TECHNIQUE}: `) });
    const before = (await pill.getAttribute('aria-label'))!.match(/: (.+)\. Change$/)![1]!;
    const target = before === 'Competent' ? 'Learning' : 'Competent';

    try {
      await pill.click();
      await page.getByRole('menuitemradio', { name: target }).click();
      await expect(pill).toHaveAccessibleName(`Progress on ${TECHNIQUE}: ${target}. Change`);

      await page.reload();
      await expect(pill).toHaveAccessibleName(`Progress on ${TECHNIQUE}: ${target}. Change`);
      await page
        .getByRole('group', { name: 'My progress' })
        .getByRole('button', { name: new RegExp(`^${target} \\d+ techniques?$`) })
        .click();
      await expect(card).toBeVisible();
    } finally {
      await page.goto(`/techniques?q=${encodeURIComponent(TECHNIQUE)}`);
      await pill.click();
      await page.getByRole('menuitemradio', { name: before }).click();
      await expect(pill).toHaveAccessibleName(`Progress on ${TECHNIQUE}: ${before}. Change`);
    }
  });
});

test.describe('the technique catalogue, as a system administrator', () => {
  test.use({ storageState: storageState.sysadmin });

  test('reaches a technique from its icon buttons', async ({ page }) => {
    await page.goto('/admin/techniques');
    await page.getByLabel('Search technique').fill(TECHNIQUE);
    await expect(page).toHaveURL(/q=Sentai/);
    const card = page.getByTestId('technique-card').filter({ hasText: TECHNIQUE });
    await expect(card).toHaveCount(1);
    await expect(card.getByRole('button', { name: `Delete ${TECHNIQUE}` })).toBeVisible();

    await card.getByRole('button', { name: `Edit ${TECHNIQUE}` }).click();
    await expect(page).toHaveURL(/\/admin\/techniques\/[0-9a-f-]{36}\/edit$/);

    await page.goBack();
    await page
      .getByTestId('technique-card')
      .filter({ hasText: TECHNIQUE })
      .getByRole('button', { name: `Show ${TECHNIQUE}` })
      .click();
    await expect(page).toHaveURL(/\/admin\/techniques\/[0-9a-f-]{36}$/);
  });
});
