import { expectAccessible } from '../fixtures/a11y.js';
import { storageState, type Role } from '../fixtures/env.js';
import { expect, test } from '../fixtures/test.js';
import { world } from '../fixtures/world.js';

import type { Page } from '@playwright/test';

/**
 * WCAG 2.1 A/AA checks with axe on the main page of each area, as each role
 * sees it. Serious and critical violations fail; the rest is attached to
 * the report (see fixtures/a11y.ts).
 */
type Check = { path: string; ready: (page: Page) => Promise<void> };

const heading = (name: string) => async (page: Page) => {
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
};

const PAGES: Partial<Record<Role | 'anonymous', Check[]>> = {
  anonymous: [
    { path: '/', ready: heading("Your club's taido – all in one place.") },
    {
      path: '/login',
      ready: async (p) =>
        expect(p.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible(),
    },
    { path: '/register', ready: heading('Create an account') },
    {
      path: '/forgot-password',
      ready: async (p) => expect(p.getByRole('button', { name: 'Send link' })).toBeVisible(),
    },
  ],
  student: [
    { path: '/dashboard', ready: heading('welcome back') },
    { path: '/training', ready: heading('Training log') },
    { path: '/techniques', ready: heading('Techniques') },
    { path: '/patterns', ready: heading('Patterns') },
    { path: '/progression', ready: heading('Progression') },
    { path: '/grading-history', ready: heading('Grading history') },
    { path: '/gradings', ready: heading('Gradings') },
    { path: '/gradings/checklists/tai_in', ready: heading('Grading checklists') },
    { path: '/profile', ready: async (p) => expect(p.getByLabel('First name')).toBeVisible() },
  ],
  instructor: [
    { path: '/students', ready: heading('Students') },
    { path: '/gradings/new', ready: heading('New grading') },
    { path: '/gradings/conditions', ready: heading('Conditions to follow up') },
  ],
  orgadmin: [
    { path: '/my-organisation', ready: heading('My organisation') },
    { path: '/admin/grading-results', ready: heading('Grading report') },
  ],
  sysadmin: [
    { path: '/admin/users', ready: heading('Users') },
    { path: '/admin/organisations', ready: heading('Organisations') },
    { path: '/admin/rank-requirements', ready: heading('Rank requirements') },
    { path: '/admin/legal-documents', ready: heading('Terms and privacy') },
    { path: '/admin/feature-flags', ready: heading('Feature flags') },
    { path: '/admin/grading-examiners', ready: heading('Examiner register') },
    {
      path: '/admin/system-docs?doc=docs/information-model/README.md',
      ready: heading('Information model'),
    },
  ],
};

for (const [role, checks] of Object.entries(PAGES)) {
  // The signed-out checks are read-only, so they also run against staging (@smoke).
  const details = role === 'anonymous' ? { tag: '@smoke' } : {};
  test.describe(`as ${role}`, details, () => {
    if (role !== 'anonymous') test.use({ storageState: storageState[role as Role] });

    for (const { path, ready } of checks ?? []) {
      test(`${path} has no serious accessibility violations`, async ({ page }, testInfo) => {
        await page.goto(path);
        await ready(page);
        await expectAccessible(page, testInfo, path);
      });
    }
  });
}

/**
 * Dialogs with form fields, checked open. Their date pickers once carried an
 * aria-label that didn't contain the visible date (WCAG 2.5.3).
 */
test.describe('dialogs', () => {
  test.describe('as student', () => {
    test.use({ storageState: storageState.student });

    test('the progress editor has no serious accessibility violations', async ({
      page,
    }, testInfo) => {
      await page.goto('/techniques');
      await page
        .getByRole('button', { name: /^Notes on / })
        .first()
        .click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectAccessible(page, testInfo, 'progress editor');
    });

    test('the past-grading form has no serious accessibility violations', async ({
      page,
    }, testInfo) => {
      await page.goto('/grading-history');
      await page.getByRole('button', { name: 'Add past grading' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectAccessible(page, testInfo, 'past-grading form');
    });
  });

  test.describe('as instructor', () => {
    test.use({ storageState: storageState.instructor });

    test("a student's progress editor has no serious accessibility violations", async ({
      page,
    }, testInfo) => {
      await page.goto(`/students/${world().users.student.id}`);
      await page
        .getByRole('button', { name: /^Progress:/ })
        .first()
        .click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectAccessible(page, testInfo, "student's progress editor");
    });
  });
});
