import { test as setup, expect } from '@playwright/test';

import { API_URL, BASE_URL, storageState, sysadmin } from '../fixtures/env.js';

/**
 * Signs the seeded sysadmin in through better-auth once and saves the session
 * cookie, so tests start signed in with `test.use({ storageState })`.
 * More roles (orgadmin, instructor, student) are added here as tests need them.
 */
setup('sign in as sysadmin', async ({ request }) => {
  const res = await request.post(`${API_URL}/api/auth/sign-in/email`, {
    data: { email: sysadmin.email, password: sysadmin.password },
    headers: { Origin: new URL(BASE_URL).origin },
  });
  expect(res.status(), await res.text()).toBe(200);
  await request.storageState({ path: storageState.sysadmin });
});
