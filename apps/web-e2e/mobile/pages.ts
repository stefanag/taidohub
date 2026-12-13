import { readFileSync } from 'node:fs';

import { type Page } from '@playwright/test';

import { type Role } from '../fixtures/env.js';
import { MOBILE_DATA_PATH } from '../fixtures/mobile.js';
import { world } from '../fixtures/world.js';

/** A page the mobile tests measure; `key` names it in KNOWN_ISSUES. */
export interface MobilePage {
  key: string;
  path: () => string;
  /** Brings the page to the state worth measuring, after it has loaded. */
  prepare?: (page: Page) => Promise<void>;
}

const data = (): { eventId: string; enrolmentId: string } =>
  JSON.parse(readFileSync(MOBILE_DATA_PATH, 'utf8')) as { eventId: string; enrolmentId: string };

const at = (key: string): MobilePage => ({ key, path: () => key });

/**
 * Every page in the sidebar of each role, the public pages, and the detail
 * pages the test data reaches. A new page in the app gets a line here.
 */
export const MOBILE_PAGES: Record<Role | 'public', MobilePage[]> = {
  public: ['/', '/login', '/register', '/forgot-password', '/help', '/help/getting-started'].map(
    at,
  ),
  student: [
    '/dashboard',
    '/progression',
    '/grading-history',
    '/techniques',
    '/patterns',
    '/training',
    '/self-test',
    '/gradings',
    '/profile',
    '/settings',
    '/settings/labels',
    '/my-data',
  ].map(at),
  instructor: [
    at('/students'),
    { key: '/students/:userId', path: () => `/students/${world().users.student.id}` },
    at('/admin/requirement-sets'),
    at('/admin/rank-requirements'),
    at('/gradings/conditions'),
    { key: '/gradings/:eventId', path: () => `/gradings/${data().eventId}` },
    {
      key: '/gradings/:eventId/enrolments/:enrolmentId/protocol',
      path: () => `/gradings/${data().eventId}/enrolments/${data().enrolmentId}/protocol`,
      prepare: async (page) => {
        // The protocol itself, not the button that starts it.
        const start = page.getByRole('button', { name: 'Start protocol' });
        if (await start.isVisible()) await start.click();
      },
    },
  ],
  orgadmin: [
    '/my-organisation',
    '/admin/grading-results',
    '/admin/legal-documents',
    '/pending-operations',
    '/gradings/new',
  ].map(at),
  sysadmin: [
    at('/admin/users'),
    at('/admin/organisations'),
    {
      key: '/admin/organisations/:organisationId',
      path: () => `/admin/organisations/${world().club.id}`,
    },
    at('/admin/belt-catalog'),
    at('/admin/techniques'),
    at('/admin/techniques/new'),
    at('/admin/patterns'),
    at('/admin/labels'),
    at('/admin/feature-flags'),
    at('/admin/statistics'),
    at('/admin/audit-log'),
    at('/admin/system-docs'),
    at('/admin/grading-examiners'),
    at('/gradings/checklists/tai_in'),
  ],
  outsider: [],
  linguist: [],
};
