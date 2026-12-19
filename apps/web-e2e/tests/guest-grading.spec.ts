import { Api } from '../fixtures/api.js';
import { expectAccessible } from '../fixtures/a11y.js';
import { emailLink } from '../fixtures/email.js';
import { storageState, type Role } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';
import { unique, world } from '../fixtures/world.js';

import type { Browser, Page } from '@playwright/test';

/**
 * Guest enrolment through a grading's shared link
 * (plan 2026-12-19-guest-grading-enrolment): the club's admin creates the
 * link, a taidoka without an account enrols and confirms the address, and the
 * grading's examiner approves; the guest is then on the list, marked Guest.
 */
test.describe.configure({ mode: 'serial' });

async function pageAs(browser: Browser, role: Role | null): Promise<Page> {
  const context = await browser.newContext(
    role ? { storageState: storageState[role] } : { storageState: { cookies: [], origins: [] } },
  );
  await context.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
  return context.newPage();
}

test('a guest enrols through the link and the examiner approves', async ({ browser }, testInfo) => {
  const w = world();
  const today = new Date().toISOString().slice(0, 10);
  const title = `E2E guests ${unique()}`;
  const email = `guest-${unique()}@example.com`;
  const api = await Api.as(storageState.sysadmin);
  let eventId: string | undefined;
  try {
    await api.setFeatureFlag('guest-grading-enrolment', true);
    const club = (await api.gradingOrganisers()).find((o) => o.id === w.club.id)!;
    const rank = club.ranks.at(-1)!;
    await api.appointExaminer(w.federation.id, w.users.instructor.id, rank.id);
    const event = await api.createGradingEvent({
      organisationId: w.club.id,
      date: today,
      title,
      status: 'published',
      rankIds: [rank.id],
    });
    eventId = event.id;
    await api.setGradingExaminers(event.id, [{ userId: w.users.instructor.id, isHead: true }]);

    let link = '';
    await test.step('the club’s admin creates the link', async () => {
      const admin = await pageAs(browser, 'orgadmin');
      await admin.goto(`/gradings/${event.id}`);
      const card = admin.getByTestId('guest-link');
      await card.getByRole('button', { name: 'Create a link' }).click();
      const input = card.getByRole('textbox', { name: 'Enrolment link' });
      await expect(input).toHaveValue(/\/grading-guest\//);
      link = new URL(await input.inputValue()).pathname;
      await admin.context().close();
    });

    await test.step('a taidoka without an account enrols', async () => {
      const guest = await pageAs(browser, null);
      await guest.goto(link);
      await expect(guest.getByRole('heading', { name: 'Enrol in the grading' })).toBeVisible();
      await expect(guest.getByText(title)).toBeVisible();
      await expectAccessible(guest, testInfo, 'guest enrolment form');
      await guest.getByLabel('First name').fill('Aiko');
      await guest.getByLabel('Last name').fill('Guest');
      await guest.getByLabel('Date of birth').fill('2008-05-17');
      await guest.getByLabel('Sex').selectOption('F');
      await guest.getByLabel('Club').selectOption({ label: w.club.nameEn });
      await guest.getByLabel('Email').fill(email);
      const privacy = guest.getByRole('checkbox');
      if (await privacy.count()) await privacy.check();
      await guest.getByRole('button', { name: 'Enrol' }).click();
      await expect(guest.getByRole('status')).toContainText(email);

      const confirm = new URL(await emailLink('guest-enrolment-confirm', email));
      await guest.goto(confirm.pathname + confirm.search);
      await expect(guest.getByTestId('guest-application')).toContainText('Waiting for approval');
      await guest.context().close();
    });

    await test.step('the examiner approves, and the guest is on the list', async () => {
      const examiner = await pageAs(browser, 'instructor');
      await examiner.goto(`/gradings/${event.id}`);
      const applications = examiner.getByTestId('guest-applications');
      await expect(applications).toContainText('Guest enrolments (1 waiting)');
      await expect(applications).toContainText(email);
      await applications.getByRole('button', { name: 'Approve' }).click();
      const row = examiner.getByTestId('grading-enrolment').filter({ hasText: 'Aiko Guest' });
      await expect(row.getByTestId('guest-badge')).toHaveText('Guest');
      await examiner.context().close();
    });
  } finally {
    if (eventId) await api.cancelGradingEvent(eventId);
    await api.setFeatureFlag('guest-grading-enrolment', false);
    await api.dispose();
  }
});
