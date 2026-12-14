import {
  ErrorComponent,
  Outlet,
  useRouterState,
  type ErrorComponentProps,
} from '@tanstack/react-router';
import { WifiOff } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { useOnline } from '@/shared/lib/pwa';
import { Button } from '@/shared/ui/button';

/**
 * The installed app's service worker can start the app without a network,
 * but the app still needs the API at boot (the feature flag map). Offline,
 * that request waits for the network, so the boot fallback says the app is
 * offline instead of loading for ever; it carries on by itself once the
 * network is back.
 */
export function OfflineNotice({
  page = false,
}: {
  /** A page that needs the network, rather than the app's start. */
  page?: boolean;
}): React.ReactElement {
  const { t } = useTranslation();
  // Inside the app layout the page already sits in its <main>.
  const Root = page ? 'div' : 'main';
  return (
    <Root
      className="container flex flex-col items-center gap-4 py-16 text-center"
      data-testid="app-offline"
    >
      <WifiOff aria-hidden className="size-10 text-on-surface-variant" />
      <h1 className="text-xl font-semibold">{t('pwa.offline.title')}</h1>
      <p className="max-w-md text-on-surface-variant">
        {t(page ? 'pwa.offline.pageBody' : 'pwa.offline.body')}
      </p>
      <Button onClick={() => window.location.reload()}>{t('pwa.offline.retry')}</Button>
    </Root>
  );
}

/** Shown while the app boots: loading, or offline. */
export function BootFallback(): React.ReactElement {
  const { t } = useTranslation();
  const online = useOnline();
  if (!online) return <OfflineNotice />;
  return (
    <div className="container py-12 text-center text-on-surface-variant">{t('common.loading')}</div>
  );
}

/** Root error boundary: an offline failure says so; any other keeps the router's default. */
export function RootError(props: ErrorComponentProps): React.ReactElement {
  const online = useOnline();
  if (!online) return <OfflineNotice />;
  return <ErrorComponent {...props} />;
}

/**
 * The root's outlet. Pages outside the signed-in layout (sign-in,
 * registration, password reset) all need the server, so offline they say so;
 * the signed-in layout decides for itself (`_app.tsx`).
 */
export function RootOutlet(): React.ReactElement {
  const online = useOnline();
  const inApp = useRouterState({
    select: (state) => state.matches.some((match) => match.routeId === '/_app'),
  });
  if (!online && !inApp) return <OfflineNotice />;
  return <Outlet />;
}
