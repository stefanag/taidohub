import { Api } from '../fixtures/api.js';
import { BEHIND_CADDY, storageState } from '../fixtures/env.js';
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
      await expect(page.getByTestId('br-image-preview')).toBeVisible();
      await page.getByRole('button', { name: /save/i }).click();

      await expect(row.getByRole('img', { name: `${name} belt` })).toBeVisible();
      const src = await row.getByRole('img', { name: `${name} belt` }).getAttribute('src');
      // A public file, served by the web server (Caddy in CI) at /files/….
      expect(src).toMatch(/\/files\/[0-9a-f-]{36}\.png$/);
      // The picture itself loads.
      expect(
        await row
          .getByRole('img', { name: `${name} belt` })
          .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth),
      ).toBe(1);
      if (BEHIND_CADDY) {
        // Caddy serves the file itself, with the stored-file headers.
        const file = await page.request.get(src!);
        expect(file.status()).toBe(200);
        expect(file.headers()['content-type']).toBe('image/png');
        expect(file.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
        expect(file.headers()['content-security-policy']).toContain('sandbox');
        expect(file.headers()['x-content-type-options']).toBe('nosniff');
      }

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

  test("a sysadmin uploads a shogo title's belt picture, shown in the catalog", async ({
    page,
  }) => {
    const id = unique();
    const code = `e2e-${id}`;
    const name = `Shogo${id}`;
    const api = await Api.as(storageState.sysadmin);
    await api.createShogoTitle(code, name);
    try {
      await page.goto('/admin/belt-catalog');
      await page.getByRole('tab', { name: 'Shogo titles' }).click();
      const row = page.getByRole('row').filter({ hasText: code });
      await row.getByRole('button', { name: /edit/i }).click();

      await page.getByLabel('Belt picture').setInputFiles({
        name: 'shogo.png',
        mimeType: 'image/png',
        buffer: PNG,
      });
      await expect(page.getByTestId('sh-image-preview')).toBeVisible();
      await page.getByRole('button', { name: /save/i }).click();

      const picture = row.getByRole('img', { name: `${name} belt` });
      await expect(picture).toBeVisible();
      // A public file, like a rank's picture, and it loads.
      expect(await picture.getAttribute('src')).toMatch(/\/files\/[0-9a-f-]{36}\.png$/);
      await expect
        .poll(() => picture.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
        .toBe(1);

      // Removed again, the belt is drawn from its colours.
      await row.getByRole('button', { name: /edit/i }).click();
      await page.getByRole('button', { name: 'Remove picture' }).click();
      await page.getByRole('button', { name: /save/i }).click();
      await expect(picture).toHaveCount(0);
    } finally {
      await api.deleteShogoTitle(code);
      await api.dispose();
    }
  });
});
