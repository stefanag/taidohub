import { createRoute } from '@tanstack/react-router';
import { z } from 'zod';

import { publicLayoutRoute } from './_public.js';

import { GradingGuestConfirmPage } from '@/pages/grading-guest';

interface ConfirmSearch {
  token: string;
}

const SearchSchema = z.object({ token: z.string().catch('') });

/** The confirmation link in a guest's email. */
export const gradingGuestConfirmRoute = createRoute({
  getParentRoute: () => publicLayoutRoute,
  path: '/grading-guest/confirm',
  validateSearch: (raw: Record<string, unknown>): ConfirmSearch => SearchSchema.parse(raw),
  component: GradingGuestConfirmRouteComponent,
});

function GradingGuestConfirmRouteComponent() {
  const { token } = gradingGuestConfirmRoute.useSearch();
  return <GradingGuestConfirmPage token={token} />;
}

export const Route = gradingGuestConfirmRoute;
