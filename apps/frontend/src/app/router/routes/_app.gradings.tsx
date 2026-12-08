import { createRoute, Outlet } from '@tanstack/react-router';

import { appLayoutRoute } from './_app.js';

/**
 * `/gradings` layout: the list, a new grading, and one grading with its
 * edit form. The pages handle the `grading-events` flag being off.
 */
export const gradingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/gradings',
  component: () => <Outlet />,
});

export const Route = gradingsRoute;
