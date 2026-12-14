import { createRootRoute } from '@tanstack/react-router';
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools';
import * as React from 'react';

import { FeatureFlagsProvider } from '@/app/providers/FeatureFlagsProvider';
import { BootFallback, RootError, RootOutlet } from '@/app/router/boot';
import { UpdateAvailableBar } from '@/features/install-app';
import { ImpersonationBanner } from '@/widgets/impersonation-banner';

/**
 * Bare root layout. Chrome lives in the `_public` and `_app` layout routes;
 * the root only renders the outlet and the dev-only devtools panel. The
 * `<FeatureFlagsProvider>` wraps everything so anonymous public pages
 * (e.g. `/ranks/:slug`) can read flags too.
 *
 * The provider suspends at app boot while it fetches the resolved flag map
 * from `GET /api/feature-flags`, so we wrap it in a `<Suspense>` boundary
 * with a minimal loading fallback. `BootFallback` and `RootError` say so
 * when the installed app starts without a network. `<UpdateAvailableBar>`
 * offers a new version of the installed app on every page.
 */
function RootComponent(): React.ReactElement {
  return (
    <React.Suspense fallback={<BootFallback />}>
      <FeatureFlagsProvider>
        <ImpersonationBanner />
        <UpdateAvailableBar />
        <RootOutlet />
        {import.meta.env.DEV ? (
          <React.Suspense fallback={null}>
            <TanStackRouterDevtools position="bottom-right" />
          </React.Suspense>
        ) : null}
      </FeatureFlagsProvider>
    </React.Suspense>
  );
}

export const rootRoute = createRootRoute({
  component: RootComponent,
  errorComponent: RootError,
});

export const Route = rootRoute;
