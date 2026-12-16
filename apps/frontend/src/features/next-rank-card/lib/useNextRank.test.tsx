import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { useNextRank } from './useNextRank.js';

const s = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[] }));

const TITLES = [
  { code: 'renshi', nameEn: 'Renshi', sortOrder: 1 },
  { code: 'kyoshi', nameEn: 'Kyoshi', sortOrder: 2 },
  { code: 'hanshi', nameEn: 'Hanshi', sortOrder: 3 },
];

vi.mock('@/entities/belt-rank', () => ({
  listBeltRanksQueryOptions: () => ({
    queryKey: ['ranks'],
    queryFn: async () => [{ id: 'dan6', nextRankId: null }],
  }),
}));
vi.mock('@/entities/rank-history', () => ({
  gradingHistoryQueryOptions: (userId: string) => ({
    queryKey: ['history', userId],
    queryFn: async () => ({ data: s.rows }),
  }),
}));
vi.mock('@/entities/shogo-title', () => ({
  listShogoTitlesQueryOptions: () => ({ queryKey: ['shogo'], queryFn: async () => TITLES }),
}));

function row(date: string, shogoTitle: string | null, result = 'pass') {
  return { rankId: 'dan6', date, result, shogoTitle, verified: true };
}

function run() {
  const qc = new QueryClient();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return renderHook(() => useNextRank('u1'), { wrapper });
}

describe('useNextRank currentShogo', () => {
  it('is the highest title on any passed grading, not only the latest', async () => {
    s.rows = [row('2020-01-01', 'renshi'), row('2024-01-01', 'kyoshi'), row('2025-06-01', null)];
    const { result } = run();
    await waitFor(() => expect(result.current.currentShogo?.code).toBe('kyoshi'));
  });

  it('ignores titles on failed gradings', async () => {
    s.rows = [row('2020-01-01', 'renshi'), row('2024-01-01', 'hanshi', 'fail')];
    const { result } = run();
    await waitFor(() => expect(result.current.currentShogo?.code).toBe('renshi'));
  });

  it('is null without a title', async () => {
    s.rows = [row('2020-01-01', null)];
    const { result } = run();
    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(result.current.currentShogo).toBeNull();
  });
});
