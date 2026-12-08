import { createRoute } from '@tanstack/react-router';

import { gradingsRoute } from './_app.gradings.js';

import { GradingEventEditPage } from '@/pages/grading-event-edit';

/** `/gradings/new`: create a grading (instructors and admins). */
export const gradingNewRoute = createRoute({
  getParentRoute: () => gradingsRoute,
  path: '/new',
  component: GradingEventEditPage,
});

export const Route = gradingNewRoute;
