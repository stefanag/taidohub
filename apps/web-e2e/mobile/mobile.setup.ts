import { writeFileSync } from 'node:fs';

import { test as setup } from '@playwright/test';

import { Api } from '../fixtures/api.js';
import { storageState } from '../fixtures/env.js';
import { MOBILE_DATA_PATH } from '../fixtures/mobile.js';
import { world } from '../fixtures/world.js';

/**
 * A grading today in the test club, with the instructor as head examiner, the
 * student enrolled and the examiner's protocol started, so the mobile tests
 * can measure the grading page and the protocol. Runs after the desktop
 * tests, so it uses a rank they do not.
 */
setup('a grading with an enrolment', async () => {
  const w = world();
  const api = await Api.as(storageState.sysadmin);
  try {
    const club = (await api.gradingOrganisers()).find((o) => o.id === w.club.id)!;
    const rank = club.ranks[4]!;
    await api.appointExaminer(w.federation.id, w.users.instructor.id, rank.id);
    const event = await api.createGradingEvent({
      organisationId: w.club.id,
      date: new Date().toISOString().slice(0, 10),
      title: `E2E mobile ${w.runId}`,
      status: 'published',
      rankIds: [rank.id],
    });
    await api.setGradingExaminers(event.id, [{ userId: w.users.instructor.id, isHead: true }]);
    await api.enrolInGrading(event.id, w.users.student.id, rank.id);
    const detail = await api.gradingEvent(event.id);
    const enrolmentId = detail.enrolments.find((e) => e.userId === w.users.student.id)!.id;
    const examiner = await Api.as(storageState.instructor);
    try {
      await examiner.startGradingProtocol(enrolmentId, w.users.instructor.id);
    } finally {
      await examiner.dispose();
    }
    writeFileSync(MOBILE_DATA_PATH, JSON.stringify({ eventId: event.id, enrolmentId }));
  } finally {
    await api.dispose();
  }
});
