import { createRoute } from '@tanstack/react-router';

import { gradingEventRoute } from './_app.gradings.$eventId.js';

import { GradingEventEditPage } from '@/pages/grading-event-edit';

/** `/gradings/$eventId/edit`: edit a grading (its organisers). */
export const gradingEventEditRoute = createRoute({
  getParentRoute: () => gradingEventRoute,
  path: '/edit',
  component: GradingEventEditPage,
});

export const Route = gradingEventEditRoute;
