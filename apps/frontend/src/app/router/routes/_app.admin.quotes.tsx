import { createRoute, redirect } from '@tanstack/react-router';

import { appLayoutRoute } from './_app.js';

import { authClient } from '@/features/auth-by-email';
import { AdminQuotesPage } from '@/pages/admin-quotes';


/**
 * Sysadmin-only: the system standard quotes. Sits under `_app` for the
 * session check; this `beforeLoad` sends everyone else to `/dashboard`.
 */
export const adminQuotesRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/admin/quotes',
  beforeLoad: async () => {
    try {
      const result = await authClient.getSession();
      const role = (result.data?.user as { role?: string } | undefined)?.role;
      if (role !== 'sysadmin') {
        throw redirect({ to: '/dashboard' });
      }
    } catch (err) {
      if (err && typeof err === 'object' && 'options' in err) throw err;
      throw redirect({ to: '/login' });
    }
  },
  component: AdminQuotesPage,
});

export const Route = adminQuotesRoute;
