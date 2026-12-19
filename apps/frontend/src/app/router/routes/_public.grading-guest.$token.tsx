import { createRoute } from '@tanstack/react-router';

import { publicLayoutRoute } from './_public.js';

import { GradingGuestEnrolmentPage } from '@/pages/grading-guest';

/** A grading's shared guest-enrolment link (plan 2026-12-19-guest-grading-enrolment). */
export const gradingGuestRoute = createRoute({
  getParentRoute: () => publicLayoutRoute,
  path: '/grading-guest/$token',
  component: GradingGuestRouteComponent,
});

function GradingGuestRouteComponent() {
  const { token } = gradingGuestRoute.useParams();
  return <GradingGuestEnrolmentPage token={token} />;
}

export const Route = gradingGuestRoute;
