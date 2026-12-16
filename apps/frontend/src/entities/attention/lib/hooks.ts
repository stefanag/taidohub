import { useQuery } from '@tanstack/react-query';

import { getAttention } from '../api/attention.api.js';

export const attentionKeys = { all: ['attention'] as const };

/** What needs the signed-in user's attention, for the dashboard. */
export function useAttentionQuery() {
  return useQuery({ queryKey: attentionKeys.all, queryFn: getAttention });
}
