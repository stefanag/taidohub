import { ErrorComponent, type ErrorComponentProps } from '@tanstack/react-router';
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
function OfflineNotice(): React.ReactElement {
  const { t } = useTranslation();
  return (
    <main
      className="container flex flex-col items-center gap-4 py-16 text-center"
      data-testid="app-offline"
    >
      <WifiOff aria-hidden className="size-10 text-on-surface-variant" />
      <h1 className="text-xl font-semibold">{t('pwa.offline.title')}</h1>
      <p className="max-w-md text-on-surface-variant">{t('pwa.offline.body')}</p>
      <Button onClick={() => window.location.reload()}>{t('pwa.offline.retry')}</Button>
    </main>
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
