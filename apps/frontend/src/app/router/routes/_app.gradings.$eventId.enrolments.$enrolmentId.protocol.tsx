import { createRoute } from '@tanstack/react-router';

import { gradingEventRoute } from './_app.gradings.$eventId.js';

import { GradingProtocolPage } from '@/pages/grading-protocol';

/** `/gradings/$eventId/enrolments/$enrolmentId/protocol`: an examiner's grading protocol. */
export const gradingProtocolRoute = createRoute({
  getParentRoute: () => gradingEventRoute,
  path: '/enrolments/$enrolmentId/protocol',
  component: GradingProtocolPage,
});

export const Route = gradingProtocolRoute;
