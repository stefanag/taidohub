import { createRoute } from '@tanstack/react-router';

import { appLayoutRoute } from './_app.js';

import { AdminGradingExaminersPage } from '@/pages/admin-grading-examiners';

/**
 * The federations' examiner registers. Under `_app`, so a session is
 * required; which federations the user keeps a register for is answered by
 * the API (federation orgadmins and sysadmins).
 */
export const adminGradingExaminersRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/admin/grading-examiners',
  component: AdminGradingExaminersPage,
});

export const Route = adminGradingExaminersRoute;
