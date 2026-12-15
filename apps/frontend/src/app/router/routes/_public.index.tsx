import { createRoute, redirect } from '@tanstack/react-router';

import { publicLayoutRoute } from './_public.js';

import { authClient } from '@/features/auth-by-email';
import { LandingPage } from '@/pages/landing';


export const indexRoute = createRoute({
  getParentRoute: () => publicLayoutRoute,
  path: '/',
  beforeLoad: async () => {
    let hasSession = false;
    try {
      const result = await authClient.getSession();
      hasSession = Boolean(result.data);
    } catch {
      /* swallow — `hasSession` stays false */
    }
    if (hasSession) {
      throw redirect({ to: '/dashboard' });
    }
  },
  component: LandingPage,
});

export const Route = indexRoute;
