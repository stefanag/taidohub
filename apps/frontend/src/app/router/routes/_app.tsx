import {
  createRoute,
  Link,
  Outlet,
  redirect,
  useRouter,
  useRouterState,
} from '@tanstack/react-router';
import { TriangleAlert, WifiOff } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { rootRoute } from './__root.js';

import { OfflineNotice } from '@/app/router/boot';
import { worksOffline } from '@/app/router/offline';
import { usePendingProtocolChanges, useRejectedChanges } from '@/entities/grading-protocol';
import { authClient, useSession } from '@/features/auth-by-email';
import { TourOffer } from '@/features/guided-tour';
import { useFeatureFlag } from '@/shared/lib/feature-flags';
import { forgetSession, isUnreachable, lastKnownSession, rememberSession } from '@/shared/lib/offline';
import { useOnline } from '@/shared/lib/pwa';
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
 *
 * Without a network (or with the server down) the bar says "Offline", and
 * every page but those in `worksOffline` says it needs a network instead of
 * loading for ever (offline plan, stage 2).
 */
function AppLayout(): React.ReactElement {
  const { t } = useTranslation();
  const session = useSession();
  const { serverUnreachable } = appLayoutRoute.useRouteContext();
  const online = useOnline();
  const offline = !online || serverUnreachable;
  // When the network comes back, ask the server again rather than waiting
  // for the next navigation.
  const router = useRouter();
  React.useEffect(() => {
    if (online && serverUnreachable) void router.invalidate();
  }, [online, serverUnreachable, router]);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const offlineProtocols = useFeatureFlag('offline-protocols');
  const waiting = usePendingProtocolChanges();
  const rejected = useRejectedChanges();
  const firstRejected = rejected[0]?.change;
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
          {offline && (
            <span
              role="status"
              data-testid="offline-status"
              className="flex items-center gap-1 rounded-full bg-surface-container-high px-2 py-0.5 text-sm text-on-surface-variant"
            >
              <WifiOff aria-hidden className="size-4" />
              {waiting > 0
                ? t('pwa.offline.waiting', { count: waiting })
                : t('pwa.offline.status')}
            </span>
          )}
          {firstRejected ? (
            <Link
              to="/gradings/$eventId/enrolments/$enrolmentId/protocol"
              params={{ eventId: firstRejected.eventId, enrolmentId: firstRejected.enrolmentId }}
              className="flex items-center gap-1 rounded-full px-2 py-0.5 text-sm text-error underline-offset-4 hover:underline"
              data-testid="rejected-status"
            >
              <TriangleAlert aria-hidden className="size-4" />
              {t('pwa.rejected', { count: rejected.length })}
            </Link>
          ) : null}
          <div className="ml-auto flex items-center gap-1">
            <HelpPanel />
            <FeedbackBadge />
          </div>
        </div>
        {offline && !worksOffline(pathname, offlineProtocols) ? <OfflineNotice page /> : <Outlet />}
      </main>
    </SidebarProvider>
  );
}

export const appLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_app',
  beforeLoad: async (): Promise<{ serverUnreachable: boolean }> => {
    // Without a session the user lands on /login. When the server cannot be
    // reached, the session the app last saw lets the installed app open; the
    // layout then shows only the pages that work offline.
    let unreachable: boolean;
    try {
      const result = await authClient.getSession();
      if (result.data) {
        rememberSession(result.data);
        return { serverUnreachable: false };
      }
      unreachable = Boolean(result.error) && isUnreachable(result.error);
    } catch (error) {
      unreachable = isUnreachable(error);
    }
    if (unreachable && lastKnownSession()) return { serverUnreachable: true };
    if (!unreachable) forgetSession();
    throw redirect({ to: '/login' });
  },
  component: AppLayout,
});

export const Route = appLayoutRoute;
