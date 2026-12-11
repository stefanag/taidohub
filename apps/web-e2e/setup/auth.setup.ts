import { writeFileSync } from 'node:fs';

import { test as setup, expect } from '@playwright/test';

import { Api } from '../fixtures/api.js';
import { API_URL, BASE_URL, storageState, sysadmin } from '../fixtures/env.js';
import { unique, WORLD_PATH, type World } from '../fixtures/world.js';

setup.describe.configure({ mode: 'serial' });

/**
 * Signs the seeded sysadmin in through better-auth once and saves the session
 * cookie, so tests start signed in with `test.use({ storageState })`.
 */
setup('sign in as sysadmin', async ({ request }) => {
  const res = await request.post(`${API_URL}/api/auth/sign-in/email`, {
    data: { email: sysadmin.email, password: sysadmin.password },
    headers: { Origin: new URL(BASE_URL).origin },
  });
  expect(res.status(), await res.text()).toBe(200);
  await request.storageState({ path: storageState.sysadmin });
});

/**
 * Creates this run's two clubs under the seeded "Test National Federation"
 * (TESTNF) and its users (see `World`), and turns on the feature flags the
 * tests exercise. Each user's signed-in state is saved for `test.use`. The
 * users are new on every run, so runs against the same database don't
 * collide. All users are created here, before any test publishes a legal
 * text, so no test races a publish while setting a password.
 */
setup('create the test club and its members', async () => {
  const api = await Api.as(storageState.sysadmin);
  try {
    for (const flag of [
      'self-registration',
      'club-join-requests',
      'training-log',
      'grading-history',
      'grading-events',
      'help',
    ] as const) {
      await api.setFeatureFlag(flag, true);
    }

    const runId = unique();
    const federation = await api.organisationByShortCode('TESTNF');
    const club = await api.createClub(federation, `E2E${runId}`, `E2E Club ${runId}`);
    const otherClub = await api.createClub(federation, `E2O${runId}`, `E2E Other club ${runId}`);
    const password = `e2e-${runId}-password`;

    const members = [
      { key: 'orgadmin', organisationId: club.id, role: 'orgadmin' },
      { key: 'instructor', organisationId: club.id, role: 'instructor' },
      { key: 'student', organisationId: club.id, role: 'student' },
      { key: 'outsider', organisationId: otherClub.id, role: 'student' },
      { key: 'linguist', organisationId: null, role: null },
    ] as const;

    const users = {} as World['users'];
    for (const { key, organisationId, role } of members) {
      const email = `e2e-${key}-${runId}@example.com`;
      const name = `E2E ${key[0]!.toUpperCase()}${key.slice(1)} ${runId}`;
      const created = await api.createUserWithPassword(email, name, password);
      if (organisationId && role) await api.addMembership(created.user.id, organisationId, role);
      writeFileSync(storageState[key], JSON.stringify(created.storageState));
      users[key] = { id: created.user.id, email, name };
    }

    const world: World = {
      runId,
      federation: { id: federation.id, nameEn: federation.nameEn },
      club: { id: club.id, shortCode: club.shortCode, nameEn: club.nameEn },
      password,
      users,
    };
    writeFileSync(WORLD_PATH, JSON.stringify(world, null, 2));
  } finally {
    await api.dispose();
  }
});
