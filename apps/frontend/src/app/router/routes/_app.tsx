import { createRoute, Outlet, redirect } from '@tanstack/react-router';
import * as React from 'react';

import { rootRoute } from './__root.js';

import { authClient, useSession } from '@/features/auth-by-email';
import { TourOffer } from '@/features/guided-tour';
import { SidebarProvider, SidebarTrigger } from '@/shared/ui/sidebar';
import { AppSidebar, useNavContext } from '@/widgets/appsidebar';
import { FeedbackBadge } from '@/widgets/feedback-badge';
import { HelpPanel } from '@/widgets/help-panel';


/**
 * Auth-gated layout. Every route under this parent runs through the
 * `beforeLoad` check below and renders inside the shadcn sidebar shell.
 *
 * Layout: `<AppSidebar>` (left, persistent on desktop, Sheet on mobile) +
 * main area with a slim top bar carrying the phone and tablet `<SidebarTrigger>`
 * (left) and the `<HelpPanel>` button and `<FeedbackBadge>` (right, both viewports). The bar is
 * sticky so the badge stays visible as the page scrolls. The badge
 * self-hides when the `instructor-feedback` feature flag is off. On a tablet
 * the sidebar starts folded to its icons.
 */
function AppLayout(): React.ReactElement {
  const session = useSession();
  const impersonating = Boolean(
    (session.data?.session as { impersonatedBy?: string | null } | undefined)?.impersonatedBy,
  );
  const navContext = useNavContext();
  // On a tablet (768–1023 px) the sidebar starts folded to its icons, so the
  // page keeps most of the width; the top bar's button unfolds it.
  const [startFolded] = React.useState(
    () =>
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(min-width: 768px) and (max-width: 1023.98px)').matches,
  );
  return (
    <SidebarProvider defaultOpen={!startFolded}>
      <TourOffer impersonating={impersonating || !session.data} audience={navContext} />
      <AppSidebar />
      {/* min-w-0: the page wraps at the screen width instead of growing to its widest content. */}
      <main className="min-h-svh min-w-0 flex-1">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-outline-variant/30 bg-surface/80 px-2 py-1 backdrop-blur">
          {/* Phones open the sidebar as a panel, tablets unfold it from its icons. */}
          <div className="lg:hidden">
            <SidebarTrigger />
          </div>
          <div className="ml-auto flex items-center gap-1">
            <HelpPanel />
            <FeedbackBadge />
          </div>
        </div>
        <Outlet />
      </main>
    </SidebarProvider>
  );
}

export const appLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_app',
  beforeLoad: async () => {
    // Network/server failure is treated as "no session" so the user lands
    // on /login rather than a blank error screen.
    let hasSession = false;
    try {
      const result = await authClient.getSession();
      hasSession = Boolean(result.data);
    } catch {
      /* swallow — `hasSession` stays false */
    }
    if (!hasSession) {
      throw redirect({ to: '/login' });
    }
  },
  component: AppLayout,
});

export const Route = appLayoutRoute;
