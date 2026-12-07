import { createRoute, redirect } from '@tanstack/react-router';

import { appLayoutRoute } from './_app.js';

import { authClient } from '@/features/auth-by-email';
import { AdminSystemDocsPage } from '@/pages/admin-system-docs';

interface SystemDocsSearch {
  doc?: string;
}

/**
 * Sysadmin-only route for the system documentation. `?doc=` is the
 * repo-relative path of the document to show (the README when absent). Sits
 * under `_app` for the session check, and redirects everyone but a sysadmin to
 * `/dashboard`, like `_app.admin.statistics.tsx`.
 */
export const adminSystemDocsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/admin/system-docs',
  validateSearch: (search: Record<string, unknown>): SystemDocsSearch =>
    typeof search.doc === 'string' && search.doc !== '' ? { doc: search.doc } : {},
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
  component: function AdminSystemDocsRoute() {
    const { doc } = adminSystemDocsRoute.useSearch();
    return <AdminSystemDocsPage doc={doc} />;
  },
});

export const Route = adminSystemDocsRoute;
