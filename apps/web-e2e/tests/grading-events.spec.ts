import { readFileSync } from 'node:fs';

import { expectAccessible } from '../fixtures/a11y.js';
import { Api } from '../fixtures/api.js';
import { storageState, type Role } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';
import { unique, world } from '../fixtures/world.js';

import type { Browser, Page } from '@playwright/test';

/**
 * Grading events (plan 2026-12-08). Phase 1: an instructor publishes a club
 * grading, a student of the club enrols from the dashboard card, and a
 * student of another club does not see it. Phase 2: an appointed examiner
 * reports a pass, which the taidoka sees at once. Phase 3: a pass with
 * conditions, followed up until the examiner resolves it. Phase 4: the
 * club's admin downloads the federation report. Grading protocols phase 2:
 * the result dialog suggests a result from the score.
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
  // The dashboard card shows the club's earliest published grading, by date and then start
  // time (none last). Other tests publish club gradings for today without a start time, so this
  // one is today and starts earliest. It is cancelled at the end, even on failure, so a retry or
  // a later test never sees it.
  const date = new Date().toISOString().slice(0, 10);
  const startsAt = '00:00';
  let eventId: string | undefined;

  try {
    await test.step('the instructor publishes a grading for the club', async () => {
      const instructor = await pageAs(browser, 'instructor');
      await instructor.goto('/gradings/new');
      // The instructor organises for one club only, so it is preselected.
      const ranks = instructor.getByRole('group', { name: 'Ranks that can be graded to' });
      // The highest rank: other tests pass the student in the lowest ones, and a rank they
      // hold can't be enrolled to.
      await ranks.getByRole('checkbox').last().check();
      await instructor.getByLabel('Date').fill(date);
      await instructor.getByLabel('Start time').fill(startsAt);
      await instructor.getByLabel('Title').fill(title);
      await instructor.getByRole('combobox', { name: 'Status' }).click();
      await instructor.getByRole('option', { name: 'Published' }).click();
      await instructor.getByRole('button', { name: 'Save' }).click();
      await expect(instructor.getByRole('heading', { name: title, level: 1 })).toBeVisible();
      eventId = /\/gradings\/([0-9a-f-]{36})/.exec(instructor.url())?.[1];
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
  } finally {
    if (eventId) {
      const api = await Api.as(storageState.sysadmin);
      try {
        await api.cancelGradingEvent(eventId);
      } finally {
        await api.dispose();
      }
    }
  }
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
      const dialog = examiner.getByRole('dialog');
      // A score suggests the result the federation's thresholds give (STF's by default).
      await dialog.getByLabel('Score (0–100, optional)').fill('80');
      await expect(dialog.getByRole('status')).toHaveText('Suggested result: Failed');
      await dialog.getByLabel('Score (0–100, optional)').fill('86');
      await expect(dialog.getByRole('status')).toHaveText('Suggested result: Passed');
      await dialog.getByRole('button', { name: 'Passed', exact: true }).click();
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

test('a pass with conditions is followed up until the examiner resolves it', async ({
  page,
  browser,
}) => {
  const w = world();
  const today = new Date().toISOString().slice(0, 10);
  const deadline = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
  const task = `Redo the second form ${unique()}`;
  const api = await Api.as(storageState.sysadmin);
  try {
    const club = (await api.gradingOrganisers()).find((o) => o.id === w.club.id)!;
    // The student passed ranks[0] in the test above and can't be enrolled to it again.
    const rank = club.ranks[1]!;
    await api.appointExaminer(w.federation.id, w.users.instructor.id, rank.id);
    const event = await api.createGradingEvent({
      organisationId: w.club.id,
      date: today,
      title: `E2E conditions ${unique()}`,
      status: 'published',
      rankIds: [rank.id],
    });
    await api.setGradingExaminers(event.id, [{ userId: w.users.instructor.id, isHead: true }]);
    await api.enrolInGrading(event.id, w.users.student.id, rank.id);
    const examiner = await pageAs(browser, 'instructor');

    await test.step('the examiner reports a pass with conditions', async () => {
      await examiner.goto(`/gradings/${event.id}`);
      const row = examiner
        .getByTestId('grading-enrolment')
        .filter({ hasText: w.users.student.name });
      await row.getByRole('button', { name: 'Report result' }).click();
      const dialog = examiner.getByRole('dialog');
      await dialog.getByRole('button', { name: 'Passed with conditions…' }).click();
      await dialog.getByLabel('What must be shown or redone').fill(task);
      await dialog.getByLabel('Deadline').fill(deadline);
      await dialog.getByRole('button', { name: 'Passed with conditions', exact: true }).click();
      await expect(row.getByTestId('grading-result')).toHaveText('Passed with conditions');
      await expect(row.getByTestId('grading-condition')).toContainText(task);
    });

    await test.step('the taidoka sees their open condition, also on the dashboard', async () => {
      await page.goto('/gradings');
      await expect(page.getByTestId('own-conditions')).toContainText(task);
      await page.goto('/dashboard');
      const onDashboard = page.getByTestId('dashboard-own-conditions');
      await expect(
        onDashboard.getByRole('heading', { name: 'Your open conditions' }),
      ).toBeVisible();
      await expect(onDashboard).toContainText(task);
    });

    await test.step('the examiner resolves it from "My conditions"', async () => {
      await examiner.goto('/gradings/conditions');
      const item = examiner.getByTestId('condition-item').filter({ hasText: task });
      await expect(item.getByTestId('deadline')).toContainText('in 14 days');
      await item.getByRole('button', { name: 'Resolve condition' }).click();
      await examiner
        .getByRole('dialog')
        .getByRole('button', { name: 'Fulfilled', exact: true })
        .click();
      await expect(item).toHaveCount(0);
      await examiner.context().close();
    });

    await test.step('the taidoka sees it fulfilled, and no longer on the dashboard', async () => {
      await page.goto(`/gradings/${event.id}`);
      const mine = page.getByTestId('grading-enrolment').filter({ hasText: w.users.student.name });
      await expect(mine.getByTestId('grading-condition')).toContainText('Fulfilled');
      await page.goto('/dashboard');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByText(task)).toHaveCount(0);
    });
  } finally {
    await api.dispose();
  }
});

test('the club’s admin sees the passed gradings and downloads the report', async ({ browser }) => {
  const w = world();
  const today = new Date().toISOString().slice(0, 10);
  const admin = await pageAs(browser, 'orgadmin');
  await admin.goto('/admin/grading-results');
  await expect(admin.getByRole('heading', { name: 'Grading report', level: 1 })).toBeVisible();
  // The earlier tests passed the student at gradings in the club today.
  const table = admin.getByTestId('report-table');
  await expect(table).toContainText(today);
  await expect(table).toContainText(w.club.nameEn);

  const [download] = await Promise.all([
    admin.waitForEvent('download'),
    admin.getByRole('button', { name: 'Download CSV' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^grading-results-\d{4}-01-01-\d{4}-12-31\.csv$/);
  const csv = readFileSync((await download.path())!, 'utf8').replace(/^\uFEFF/, '');
  const [header, ...lines] = csv.split('\r\n');
  expect(header).toBe(
    'FirstName,LastName,DateOfBirth,Sex,AppliedGrade,Score,ResultGrade,Club,SbkId,Location,Date',
  );
  expect(lines.some((l) => l.endsWith(`,${today}`) && l.includes(w.club.nameEn))).toBe(true);
  await admin.context().close();
});

test('an examiner records a protocol, which keeps its marks', async ({ browser }, testInfo) => {
  const w = world();
  const today = new Date().toISOString().slice(0, 10);
  const api = await Api.as(storageState.sysadmin);
  try {
    // Grading protocols phase 3, arranged as the phase 2 test is.
    const club = (await api.gradingOrganisers()).find((o) => o.id === w.club.id)!;
    const rank = club.ranks[2]!;
    await api.appointExaminer(w.federation.id, w.users.instructor.id, rank.id);
    const event = await api.createGradingEvent({
      organisationId: w.club.id,
      date: today,
      title: `E2E protocol ${unique()}`,
      status: 'published',
      rankIds: [rank.id],
    });
    await api.setGradingExaminers(event.id, [{ userId: w.users.instructor.id, isHead: true }]);
    await api.enrolInGrading(event.id, w.users.student.id, rank.id);

    const examiner = await pageAs(browser, 'instructor');
    await examiner.goto(`/gradings/${event.id}`);
    await examiner
      .getByTestId('grading-enrolment')
      .filter({ hasText: w.users.student.name })
      .getByRole('link', { name: 'Protocol' })
      .click();
    await examiner.getByRole('button', { name: 'Start protocol' }).click();
    const score = examiner.getByTestId('protocol-score');
    await expect(score).toHaveText('100');
    await examiner.locator('[data-checkpoint="kiso.rei.shui"]').click();
    await examiner.locator('[data-checkpoint="kihon.keri.bui"]').click();
    await expect(score).toHaveText('98');
    await expect(examiner.getByRole('status')).toHaveText('Saved');
    await examiner.getByLabel('Good points').fill('Strong kiai');
    await examiner.getByLabel('Bad points').click();

    await examiner.reload();
    await expect(examiner.getByTestId('protocol-score')).toHaveText('98');
    await expect(examiner.locator('[data-checkpoint="kihon.keri.bui"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(examiner.getByLabel('Good points')).toHaveValue('Strong kiai');
    await expectAccessible(examiner, testInfo, 'protocol');
    await examiner.context().close();
  } finally {
    await api.dispose();
  }
});

test('the head examiner approves a protocol, and the taidoka reads it', async ({
  browser,
}, testInfo) => {
  const w = world();
  const today = new Date().toISOString().slice(0, 10);
  const api = await Api.as(storageState.sysadmin);
  const second = await Api.as(storageState.orgadmin);
  try {
    // Grading protocols phase 4: two examiners record, the head approves.
    const club = (await api.gradingOrganisers()).find((o) => o.id === w.club.id)!;
    const rank = club.ranks[3]!;
    await api.appointExaminer(w.federation.id, w.users.instructor.id, rank.id);
    await api.appointExaminer(w.federation.id, w.users.orgadmin.id, rank.id);
    const event = await api.createGradingEvent({
      organisationId: w.club.id,
      date: today,
      title: `E2E approval ${unique()}`,
      status: 'published',
      rankIds: [rank.id],
    });
    await api.setGradingExaminers(event.id, [
      { userId: w.users.instructor.id, isHead: true },
      { userId: w.users.orgadmin.id, isHead: false },
    ]);
    await api.enrolInGrading(event.id, w.users.student.id, rank.id);
    const detail = await api.gradingEvent(event.id);
    const enrolmentId = detail.enrolments.find((e) => e.userId === w.users.student.id)!.id;
    const other = await second.startGradingProtocol(enrolmentId, w.users.orgadmin.id);
    await second.markCheckpoint(other, 'kiso.rei.metsuke');
    await second.updateGradingProtocol(other, { goodPoints: 'Calm breathing' });

    const head = await pageAs(browser, 'instructor');
    await head.goto(`/gradings/${event.id}/enrolments/${enrolmentId}/protocol`);
    await head.getByRole('button', { name: 'Start protocol' }).click();
    await expect(head.getByTestId('examiner-legend')).toContainText(w.users.orgadmin.name);
    await expect(head.getByText('Calm breathing')).toBeVisible();
    // Take the second examiner's fault over, mark one of one's own, and approve.
    await head.locator('[data-checkpoint="kiso.rei.metsuke"]').click();
    await head.locator('[data-checkpoint="kihon.keri.bui"]').click();
    await expect(head.getByTestId('protocol-score')).toHaveText('98');
    await expect(head.getByRole('status')).toHaveText('Saved');
    await expectAccessible(head, testInfo, 'approval');
    await head.getByRole('button', { name: 'Approve protocol' }).click();
    await head.getByRole('dialog').getByRole('button', { name: 'Approve protocol' }).click();
    // The result is reported from the approved protocol.
    await head.getByRole('button', { name: 'Report result' }).click();
    const dialog = head.getByRole('dialog');
    await expect(dialog.getByLabel('Score (0–100, optional)')).toHaveValue('98');
    await dialog.getByRole('button', { name: 'Passed', exact: true }).click();
    await head.context().close();

    const taidoka = await pageAs(browser, 'student');
    await taidoka.goto(`/gradings/${event.id}`);
    await taidoka.getByRole('link', { name: 'Show protocol' }).click();
    await expect(
      taidoka.getByRole('heading', { name: `Protocol by ${w.users.instructor.name}` }),
    ).toBeVisible();
    await expect(taidoka.locator('[data-checkpoint="kiso.rei.metsuke"]')).toHaveAttribute(
      'data-points',
      '1',
    );
    await taidoka.locator('[data-checkpoint="kiso.rei.metsuke"]').click();
    await expect(taidoka.getByTestId('explanation-text')).toBeVisible();
    await expectAccessible(taidoka, testInfo, 'read');
    await taidoka.context().close();
  } finally {
    await api.dispose();
    await second.dispose();
  }
});
