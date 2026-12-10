import { createRoute } from '@tanstack/react-router';

import { gradingsRoute } from './_app.gradings.js';

import { GradingChecklistPage } from '@/pages/grading-checklist';

/** `/gradings/checklists/$form`: a blank grading checklist with explanations. */
export const gradingChecklistRoute = createRoute({
  getParentRoute: () => gradingsRoute,
  path: '/checklists/$form',
  component: GradingChecklistPage,
});

export const Route = gradingChecklistRoute;
