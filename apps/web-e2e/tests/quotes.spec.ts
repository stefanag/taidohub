import { readFile } from 'node:fs/promises';

import { QuoteFileSchema } from '@repo/contracts/quotes';

import { storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';
import { unique } from '../fixtures/world.js';

/** A tiny but real 4×4 JPEG. */
const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAEAAQDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwCzRRRXzJ9Qf//Z',
  'base64',
);

test.describe('club quotes', () => {
  test.describe('as instructor', () => {
    test.use({ storageState: storageState.instructor });

    test('adds a quote in three languages with a private background picture, then deletes it', async ({
      page,
    }) => {
      const id = unique();
      const text = `Persevere ${id}.`;
      await page.goto('/club/quotes');
      await expect(page.getByRole('heading', { name: 'Club quotes', level: 1 })).toBeVisible();

      await page.getByRole('button', { name: 'Add quote' }).click();
      const editor = page.getByRole('region', { name: 'New quote' });
      await editor.getByLabel('Quote in Swedish').fill(`Håll i ${id}.`);
      await editor.getByLabel('Quote in English').fill(text);
      await editor.getByLabel('Quote in Finnish').fill(`Sinnikkyys ${id}.`);
      await editor.getByLabel(/Source in English/).fill('Japanese proverb');
      await editor.getByLabel('Background picture').setInputFiles({
        name: 'dojo.jpg',
        mimeType: 'image/jpeg',
        buffer: JPEG,
      });
      await editor.getByRole('button', { name: 'Save' }).click();
      await expect(page.getByRole('status')).toHaveText('The quote is saved.');

      // Listed in the interface language, with the source given in English.
      const row = page.getByTestId('quote-row').filter({ hasText: text });
      await expect(row.getByText('— Japanese proverb')).toBeVisible();
      await expect(row.getByText('Own picture')).toBeVisible();
      // The picture is a private file, read with the session.
      const picture = row.locator('img');
      await expect(picture).toHaveAttribute('src', /\/api\/files\/[0-9a-f-]{36}$/);
      await expect
        .poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth))
        .toBeGreaterThan(0);

      await row.getByRole('button', { name: 'Delete the quote' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('button', { name: 'Delete the quote' }).click();
      await expect(row).toHaveCount(0);
    });

    test("turns the standard quotes off for the club's members, and on again", async ({ page }) => {
      await page.goto('/club/quotes');
      const toggle = page.getByRole('checkbox', {
        name: "Show the standard quotes to the club's members",
      });
      await expect(toggle).toBeEnabled();
      // On by default; a retry may find it off from the attempt before.
      await toggle.check();
      await expect(toggle).toBeChecked();
      await toggle.uncheck();
      await expect(toggle).not.toBeChecked();
      await page.reload();
      await expect(toggle).not.toBeChecked();
      await expect(toggle).toBeEnabled();
      await toggle.check();
      await expect(toggle).toBeChecked();
    });
  });

  test.describe('as student', () => {
    test.use({ storageState: storageState.student });

    test('a student manages no quotes', async ({ page }) => {
      await page.goto('/club/quotes');
      await expect(page.getByText('You do not administer or teach at any club.')).toBeVisible();
    });
  });
});

test.describe('standard quotes', () => {
  test.use({ storageState: storageState.sysadmin });

  test('a sysadmin exports them to a JSON file and imports it again, adding nothing', async ({
    page,
  }) => {
    await page.goto('/admin/quotes');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(
      /^taidohub-quotes-system-\d{4}-\d{2}-\d{2}\.json$/,
    );
    const path = await download.path();
    const file = QuoteFileSchema.parse(JSON.parse(await readFile(path, 'utf8')));
    // Texts only: no pictures and no ids.
    expect(JSON.stringify(file)).not.toMatch(/imageUrl|"id"/);

    await page.getByLabel('Choose a quote file to import').setInputFiles(path);
    const n = file.quotes.length;
    await expect(page.getByRole('status')).toHaveText(`0 quotes imported, ${n} already here.`);
  });
});
