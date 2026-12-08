import { createRoute } from '@tanstack/react-router';

import { appLayoutRoute } from './_app.js';

import { AdminGradingResultsPage } from '@/pages/admin-grading-results';

/**
 * The grading report for the federations. Under `_app`, so a session is
 * required; which organisations the user may report on is answered by the API
 * (orgadmins: their organisations and those below; sysadmins: all).
 */
export const adminGradingResultsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/admin/grading-results',
  component: AdminGradingResultsPage,
});

export const Route = adminGradingResultsRoute;
