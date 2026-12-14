import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { type Mutation, type Query } from '@tanstack/react-query';
import { type PersistedClient, type Persister } from '@tanstack/react-query-persist-client';
import { del, get, set } from 'idb-keyval';

import { isKept } from './kept.js';

const STORAGE_KEY = 'taidohub.offline.queries';

/** How long a written cache is trusted at start: the kept sets decide the rest. */
export const PERSIST_MAX_AGE = 14 * 24 * 60 * 60 * 1000;

/**
 * The query cache on the device, in IndexedDB (offline plan, stage 3): the
 * queries of kept sets, and the queued changes whose mutation key starts
 * with one of `mutationRoots`. A queued change that was being sent when the
 * app closed is written as paused, so it is sent again at the next start.
 */
export function createOfflinePersister(): Persister {
  const inner = createAsyncStoragePersister({
    storage: {
      getItem: async (key) => (await get<string>(key)) ?? null,
      setItem: (key, value) => set(key, value),
      removeItem: (key) => del(key),
    },
    key: STORAGE_KEY,
    // Write every change at once: an examiner may close the app right after
    // a tap. What is written is small (the prepared gradings).
    throttleTime: 0,
  });
  return {
    persistClient: (client: PersistedClient) =>
      inner.persistClient({
        ...client,
        clientState: {
          ...client.clientState,
          mutations: client.clientState.mutations.map((m) =>
            m.state.status === 'pending' ? { ...m, state: { ...m.state, isPaused: true } } : m,
          ),
        },
      }),
    restoreClient: async () => {
      const client = await inner.restoreClient();
      if (!client) return client;
      // Drop what has expired since it was written.
      return {
        ...client,
        clientState: {
          ...client.clientState,
          queries: client.clientState.queries.filter((q) => isKept(q.queryKey)),
        },
      };
    },
    removeClient: () => inner.removeClient(),
  };
}

/** Which queries and mutations are written to the device. */
export function offlineDehydrateOptions(
  enabled: () => boolean,
  mutationRoots: readonly string[],
): {
  shouldDehydrateQuery: (query: Query) => boolean;
  shouldDehydrateMutation: (mutation: Mutation) => boolean;
} {
  return {
    shouldDehydrateQuery: (query) =>
      enabled() && query.state.status === 'success' && isKept(query.queryKey),
    shouldDehydrateMutation: (mutation) =>
      enabled() &&
      mutation.state.status === 'pending' &&
      mutationRoots.includes(String(mutation.options.mutationKey?.[0])),
  };
}

/**
 * Asks the browser to keep the app's storage under storage pressure. Returns
 * whether it is persistent; `null` where the browser cannot say.
 */
export async function requestPersistentStorage(): Promise<boolean | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return null;
  try {
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}
