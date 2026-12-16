import { AttentionSummarySchema, type AttentionSummary } from '@repo/contracts/dashboard';
import { DashboardRoutes } from '@repo/contracts/routes';

import { httpClient } from '@/shared/api';

/** What needs the signed-in user's attention: counts and links. */
export async function getAttention(): Promise<AttentionSummary> {
  return AttentionSummarySchema.parse(await httpClient(DashboardRoutes.attention));
}
