import { createRoute } from '@tanstack/react-router';

import { publicLayoutRoute } from './_public.js';

import { GradingGuestManagePage } from '@/pages/grading-guest';

/** Where a guest sees their application and withdraws it, from the link in their emails. */
export const gradingGuestManageRoute = createRoute({
  getParentRoute: () => publicLayoutRoute,
  path: '/grading-guest/manage/$token',
  component: GradingGuestManageRouteComponent,
});

function GradingGuestManageRouteComponent() {
  const { token } = gradingGuestManageRoute.useParams();
  return <GradingGuestManagePage token={token} />;
}

export const Route = gradingGuestManageRoute;
