
import { storageState, type Role } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';
import { unique } from '../fixtures/world.js';

import type { Browser, Page } from '@playwright/test';

/**
 * Grading events, phase 1 (plan 2026-12-08): an instructor publishes a club
 * grading, a student of the club enrols from the dashboard card, and a
 * student of another club does not see it.
 */
test.use({ storageState: storageState.student });

async function pageAs(browser: Browser, role: Role): Promise<Page> {
  const context = await browser.newContext({ storageState: storageState[role] });
  await context.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
  return context.newPage();
}

test('an instructor publishes a club grading and a student enrols from the dashboard', async ({
  page,
  browser,
}) => {
  const title = `E2E grading ${unique()}`;
  const date = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  await test.step('the instructor publishes a grading for the club', async () => {
    const instructor = await pageAs(browser, 'instructor');
    await instructor.goto('/gradings/new');
    // The instructor organises for one club only, so it is preselected.
    const ranks = instructor.getByRole('group', { name: 'Ranks that can be graded to' });
    await ranks.getByRole('checkbox').first().check();
    await instructor.getByLabel('Date').fill(date);
    await instructor.getByLabel('Title').fill(title);
    await instructor.getByRole('combobox', { name: 'Status' }).click();
    await instructor.getByRole('option', { name: 'Published' }).click();
    await instructor.getByRole('button', { name: 'Save' }).click();
    await expect(instructor.getByRole('heading', { name: title, level: 1 })).toBeVisible();
    await instructor.context().close();
  });

  await test.step('a student of the club enrols from the dashboard card', async () => {
    await page.goto('/dashboard');
    const card = page.getByTestId('next-grading-card');
    await expect(card).toContainText(title);
    await card.getByRole('button', { name: 'Enrol' }).click();
    await expect(card.getByTestId('grading-enrolled')).toBeVisible();
    await page.reload();
    await expect(card.getByTestId('grading-enrolled')).toBeVisible();
    await expect(card.getByRole('button', { name: 'Enrol' })).toHaveCount(0);
  });

  await test.step('a student of another club does not see it', async () => {
    const outsider = await pageAs(browser, 'outsider');
    await outsider.goto('/gradings');
    const loaded = outsider
      .getByTestId('gradings-empty')
      .or(outsider.getByRole('list', { name: 'Gradings' }));
    await expect(loaded).toBeVisible();
    await expect(outsider.getByText(title)).toHaveCount(0);
    await outsider.context().close();
  });
});
