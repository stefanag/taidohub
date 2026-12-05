import { storageState } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';
import { unique } from '../fixtures/world.js';

/** Training log (plan 2026-11-24): a student logs, edits and deletes a session. */
test.use({ storageState: storageState.student });

test('a student logs a session, edits it and deletes it', async ({ page }) => {
  const notes = `E2E session ${unique()}`;
  const sessions = page.getByRole('region', { name: 'Sessions' });
  const entry = sessions.getByRole('listitem').filter({ hasText: notes });

  await page.goto('/training');

  await page.getByRole('button', { name: 'Log session' }).click();
  const dialog = page.getByRole('dialog', { name: 'Log a session' });
  await dialog.getByLabel('Duration (minutes)').fill('60');
  await dialog.getByLabel('Notes').fill(notes);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
  await expect(entry).toContainText('60 minutes');

  await entry.getByRole('button', { name: 'Edit session' }).click();
  const editor = page.getByRole('dialog');
  await editor.getByLabel('Duration (minutes)').fill('90');
  await editor.getByRole('button', { name: 'Save' }).click();
  await expect(editor).toBeHidden();
  await expect(entry).toContainText('90 minutes');

  await page.reload();
  await expect(entry).toContainText('90 minutes');

  // Deleting asks with the browser's own confirm dialog.
  page.once('dialog', (dialog) => void dialog.accept());
  await entry.getByRole('button', { name: 'Delete session' }).click();
  await expect(entry).toHaveCount(0);
});
