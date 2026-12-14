import { FeatureFlagMapSchema } from '@repo/contracts/feature-flags';
import { useSuspenseQuery } from '@tanstack/react-query';
import * as React from 'react';

import { DEFAULT_FLAGS, type FeatureFlagMap } from './flags.js';

import { httpClient } from '@/shared/api';
import { isUnreachable, lastKnownFlags, rememberFlags } from '@/shared/lib/offline';


/**
 * Context that exposes the resolved `FeatureFlagMap`. Defaults to the all-off
 * map so a missing provider doesn't blow up the tree — every call to
 * `useFeatureFlag` returns `false` in that case, matching the "flag off"
 * semantics.
 */
export const FeatureFlagsContext = React.createContext<FeatureFlagMap>(DEFAULT_FLAGS);

export interface FeatureFlagsProviderProps {
  children: React.ReactNode;
  /**
   * Optional override — primarily for tests / Storybook to inject a specific
   * map without hitting the API. Production callers omit this and the
   * provider fetches from `GET /api/feature-flags`.
   */
  flags?: FeatureFlagMap;
}

/**
 * Production path: suspends at app boot while the SPA fetches the resolved
 * flag map from `GET /api/feature-flags`. The Suspense boundary lives at the
 * router root.
 *
 * Test / Storybook path: pass `flags={{...}}` to skip the fetch entirely and
 * inject a known map synchronously.
 */
export function FeatureFlagsProvider({
  children,
  flags,
}: FeatureFlagsProviderProps): React.ReactElement {
  if (flags) {
    return <FeatureFlagsContext.Provider value={flags}>{children}</FeatureFlagsContext.Provider>;
  }
  return <FetchingProvider>{children}</FetchingProvider>;
}

function FetchingProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  // queryKey must match `featureFlagsKeys.all` from the entity hooks so the
  // sysadmin toggle mutation's `invalidateQueries(['feature-flags'])` triggers
  // a refetch of the public map exposed to the SPA.
  const { data } = useSuspenseQuery({
    queryKey: ['feature-flags'],
    queryFn: async () => {
      try {
        const flags = FeatureFlagMapSchema.parse(await httpClient('/api/feature-flags'));
        rememberFlags(flags);
        return flags;
      } catch (error) {
        // The installed app starting without a network uses the last map
        // it saw; with none, the boot says it is offline.
        const last = isUnreachable(error) ? lastKnownFlags() : null;
        if (last) return { ...DEFAULT_FLAGS, ...last };
        throw error;
      }
    },
    staleTime: Infinity,
    // With a remembered map, ask even offline so it can stand in; without
    // one, wait for the network (the boot says it is offline meanwhile).
    // Either way, ask again when the network is back.
    networkMode: lastKnownFlags() ? 'always' : 'online',
    refetchOnReconnect: 'always',
  });
  return <FeatureFlagsContext.Provider value={data}>{children}</FeatureFlagsContext.Provider>;
}
