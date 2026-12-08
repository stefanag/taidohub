import { createRoute, Outlet } from '@tanstack/react-router';

import { gradingsRoute } from './_app.gradings.js';

/** `/gradings/$eventId` layout: the grading and its edit form. */
export const gradingEventRoute = createRoute({
  getParentRoute: () => gradingsRoute,
  path: '/$eventId',
  component: () => <Outlet />,
});

export const Route = gradingEventRoute;
