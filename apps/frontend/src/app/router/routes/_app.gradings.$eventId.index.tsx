import { createRoute } from '@tanstack/react-router';

import { gradingEventRoute } from './_app.gradings.$eventId.js';

import { GradingEventPage } from '@/pages/grading-event';

/** `/gradings/$eventId`: one grading, its enrolments and what the user may do. */
export const gradingEventIndexRoute = createRoute({
  getParentRoute: () => gradingEventRoute,
  path: '/',
  component: GradingEventPage,
});

export const Route = gradingEventIndexRoute;
