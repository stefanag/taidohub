import { Api } from '../fixtures/api.js';
import { storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';
import { unique } from '../fixtures/world.js';

/** A tiny but real 1×1 PNG. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
  'base64',
);

test.describe('the belt catalog', () => {
  test.use({ storageState: storageState.sysadmin });

  test('a sysadmin uploads a belt picture, shown in the catalog and on the public page', async ({
    page,
    browser,
  }) => {
    const id = unique();
    const name = `E2e${id}`;
    const api = await Api.as(storageState.sysadmin);
    const { systemId, rank } = await api.createPublicRank(`z${id.slice(-2)}`, name);
    try {
      await page.goto('/admin/belt-catalog');
      await expect(page.getByRole('heading', { name: 'Belt catalog', level: 1 })).toBeVisible();
      await page.getByRole('tab', { name: 'Ranks' }).click();
      const row = page.getByRole('row').filter({ hasText: name });
      await row.getByRole('button', { name: /edit/i }).click();

      await page.getByLabel('Belt picture').setInputFiles({
        name: 'belt.png',
        mimeType: 'image/png',
        buffer: PNG,
      });
      await expect(page.getByTestId('belt-image-preview')).toBeVisible();
      await page.getByRole('button', { name: /save/i }).click();

      await expect(row.getByRole('img', { name: `${name} belt` })).toBeVisible();
      const src = await row.getByRole('img', { name: `${name} belt` }).getAttribute('src');
      expect(src).toMatch(new RegExp(`/api/ranks/${rank.id}/image\\?v=\\d+$`));
      // The picture itself loads, for the signed-in admin.
      expect(
        await row
          .getByRole('img', { name: `${name} belt` })
          .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth),
      ).toBe(1);

      // Signed out, as anyone reading the public page.
      const { baseURL } = test.info().project.use;
      const visitor = await browser.newPage(baseURL ? { baseURL } : {});
      try {
        await visitor.goto(`/ranks/${name.toLowerCase()}`);
        const picture = visitor.getByTestId('public-rank-image');
        await expect(picture).toBeVisible();
        expect(await picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
      } finally {
        await visitor.close();
      }
    } finally {
      await api.deleteRankAndSystem(rank.id, systemId);
      await api.dispose();
    }
  });
});
