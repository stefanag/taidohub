import { HealthResponseSchema, type HealthResponse } from '@repo/contracts/health';
import { HealthRoute } from '@repo/contracts/routes';
import { useQuery } from '@tanstack/react-query';

import { httpClient } from '@/shared/api';

/** The server's health check, which says which build it runs. */
export async function fetchServerBuild(): Promise<HealthResponse> {
  return HealthResponseSchema.parse(await httpClient(HealthRoute));
}

/** Which build the server runs; fetched when asked (the "About" dialog), not cached long. */
export function useServerBuildQuery(enabled: boolean) {
  return useQuery({
    queryKey: ['server-build'],
    queryFn: fetchServerBuild,
    enabled,
    staleTime: 0,
  });
}
