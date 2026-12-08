import { Api } from '../fixtures/api.js';
import { storageState, type Role } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';
import { unique, world } from '../fixtures/world.js';

import type { Browser, Page } from '@playwright/test';

/**
 * Grading events (plan 2026-12-08). Phase 1: an instructor publishes a club
 * grading, a student of the club enrols from the dashboard card, and a
 * student of another club does not see it. Phase 2: an appointed examiner
 * reports a pass, which the taidoka sees at once.
 */
test.use({ storageState: storageState.student });
// Serial: the phase 2 test adds a grading today in the same club, which would
// become the student's next grading on the dashboard card the phase 1 test checks.
test.describe.configure({ mode: 'serial' });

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

test('an appointed examiner reports a pass, which the taidoka sees', async ({ page, browser }) => {
  const w = world();
  const today = new Date().toISOString().slice(0, 10);
  const title = `E2E results ${unique()}`;
  const api = await Api.as(storageState.sysadmin);
  try {
    // Arranged through the API: the federation appoints the instructor, a
    // grading today in the club, the instructor as its examiner, the student enrolled.
    const club = (await api.gradingOrganisers()).find((o) => o.id === w.club.id)!;
    const rank = club.ranks[0]!;
    await api.appointExaminer(w.federation.id, w.users.instructor.id, rank.id);
    const event = await api.createGradingEvent({
      organisationId: w.club.id,
      date: today,
      title,
      status: 'published',
      rankIds: [rank.id],
    });
    await api.setGradingExaminers(event.id, [{ userId: w.users.instructor.id, isHead: true }]);
    await api.enrolInGrading(event.id, w.users.student.id, rank.id);

    await test.step('the examiner reports the pass', async () => {
      const examiner = await pageAs(browser, 'instructor');
      await examiner.goto(`/gradings/${event.id}`);
      await expect(examiner.getByTestId('grading-examiners')).toContainText(
        w.users.instructor.name,
      );
      const row = examiner
        .getByTestId('grading-enrolment')
        .filter({ hasText: w.users.student.name });
      await row.getByRole('button', { name: 'Report result' }).click();
      await examiner.getByRole('dialog').getByRole('button', { name: 'Passed' }).click();
      await expect(row.getByTestId('grading-result')).toHaveText('Passed');
      await examiner.goto('/profile');
      await expect(examiner.getByTestId('examiner-appointments')).toBeVisible();
      await examiner.context().close();
    });

    await test.step('the taidoka sees the result on the grading', async () => {
      await page.goto(`/gradings/${event.id}`);
      const mine = page.getByTestId('grading-enrolment').filter({ hasText: w.users.student.name });
      await expect(mine.getByTestId('grading-result')).toHaveText('Passed');
      await expect(mine.getByRole('button', { name: 'Withdraw' })).toHaveCount(0);
    });
  } finally {
    await api.dispose();
  }
});
