import { createRoute } from '@tanstack/react-router';

import { gradingsRoute } from './_app.gradings.js';

import { GradingConditionsPage } from '@/pages/grading-conditions';

/** `/gradings/conditions`: the conditions the examiner follows up. */
export const gradingConditionsRoute = createRoute({
  getParentRoute: () => gradingsRoute,
  path: '/conditions',
  component: GradingConditionsPage,
});

export const Route = gradingConditionsRoute;
