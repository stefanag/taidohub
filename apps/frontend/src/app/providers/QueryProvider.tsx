import { type QueryClient } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import * as React from 'react';

import {
  protocolChangeKeys,
  reapplyWaitingChanges,
  registerProtocolChanges,
} from '@/entities/grading-protocol';
import { createQueryClient } from '@/shared/api';
import {
  createOfflinePersister,
  lastKnownFlags,
  offlineDehydrateOptions,
  PERSIST_MAX_AGE,
} from '@/shared/lib/offline';

export interface QueryProviderProps {
  children: React.ReactNode;
  /** Optional override — primarily for tests/Storybook to supply a fresh client. */
  client?: QueryClient;
}

/**
 * The app's query client. With `offline-protocols` on, the graded protocols
 * an examiner prepared and their unsent changes are written to the device
 * (IndexedDB) and restored at start; restored changes are then sent, in
 * order (offline plan, stage 3). With the flag off nothing is written, and
 * what was written before is dropped at the next save.
 */
export function QueryProvider({ children, client }: QueryProviderProps): React.ReactElement {
  const [queryClient] = React.useState(() => {
    const c = client ?? createQueryClient();
    registerProtocolChanges(c);
    return c;
  });
  const [persister] = React.useState(createOfflinePersister);
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: PERSIST_MAX_AGE,
        dehydrateOptions: offlineDehydrateOptions(
          () => Boolean(lastKnownFlags()?.['offline-protocols']),
          protocolChangeKeys.all,
        ),
      }}
      onSuccess={() => {
        reapplyWaitingChanges(queryClient);
        void queryClient.resumePausedMutations();
      }}
    >
      {children}
      {import.meta.env.DEV ? <ReactQueryDevtools initialIsOpen={false} /> : null}
    </PersistQueryClientProvider>
  );
}
