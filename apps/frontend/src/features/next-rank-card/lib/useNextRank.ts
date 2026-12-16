import { useQuery } from '@tanstack/react-query';
import * as React from 'react';

import { listBeltRanksQueryOptions, type BeltRank } from '@/entities/belt-rank';
import { gradingHistoryQueryOptions } from '@/entities/rank-history';
import { listShogoTitlesQueryOptions, type ShogoTitle } from '@/entities/shogo-title';

export interface UseNextRankResult {
  /** The user's most recent passed rank, or null (no verified/pass history yet). */
  currentRank: BeltRank | null;
  /** Date of the pass that gave `currentRank`, or null. */
  currentRankDate: string | null;
  /** Whether the pass that gave `currentRank` is verified (by a club or an examiner). */
  currentRankVerified: boolean;
  /**
   * The highest shogo title (renshi, kyoshi, hanshi) on any of the user's
   * passed gradings, by the titles' `sortOrder`; null when they hold none.
   * Like `currentRank`, self-reported gradings count.
   */
  currentShogo: ShogoTitle | null;
  /** The rank after `currentRank` in the belt system, or null when there is none (highest rank) or data is still loading. */
  nextRank: BeltRank | null;
  isPending: boolean;
  isError: boolean;
  error: unknown;
}

/**
 * Derives `currentRank`/`nextRank` for a user from the unified grading-history
 * projection plus the belt-ranks catalogue.
 *
 * There is no dedicated "next rank" endpoint (see Task 22 investigation), so
 * this composes two existing reads:
 *   - `gradingHistoryQueryOptions(userId)` — history rows, each carrying a
 *     `rankId` and a `date`/`result`. The current rank is the rank on the
 *     most recent `result === 'pass'` row (rows are not guaranteed sorted by
 *     the API, so we sort by `date` desc locally, mirroring `GradingTimeline`).
 *   - `listBeltRanksQueryOptions()` — the full rank catalogue, each row
 *     carrying an explicit `nextRankId` (see `BeltRank` contract). Next rank
 *     is simply `rankMap.get(currentRank.nextRankId)`.
 *
 * `nextRank` is null both while data is loading and once resolved with no
 * next rank (student at the highest rank) — callers distinguish the two via
 * `isPending`.
 */
export function useNextRank(userId: string): UseNextRankResult {
  const historyQuery = useQuery(gradingHistoryQueryOptions(userId));
  const ranksQuery = useQuery(listBeltRanksQueryOptions());
  const shogoQuery = useQuery(listShogoTitlesQueryOptions());

  const rankMap = React.useMemo(() => {
    const m = new Map<string, BeltRank>();
    for (const r of ranksQuery.data ?? []) m.set(r.id, r);
    return m;
  }, [ranksQuery.data]);

  const latestPass = React.useMemo(() => {
    const rows = historyQuery.data?.data ?? [];
    const passed = rows
      .filter((row) => row.result === 'pass')
      .sort((a, b) => b.date.localeCompare(a.date));
    return passed[0] ?? null;
  }, [historyQuery.data]);

  const currentRank = React.useMemo<BeltRank | null>(
    () => (latestPass ? (rankMap.get(latestPass.rankId) ?? null) : null),
    [latestPass, rankMap],
  );

  const currentShogo = React.useMemo<ShogoTitle | null>(() => {
    const held = new Set(
      (historyQuery.data?.data ?? [])
        .filter((row) => row.result === 'pass' && row.shogoTitle)
        .map((row) => row.shogoTitle),
    );
    if (held.size === 0) return null;
    return (
      (shogoQuery.data ?? [])
        .filter((title) => held.has(title.code))
        .sort((a, b) => b.sortOrder - a.sortOrder)[0] ?? null
    );
  }, [historyQuery.data, shogoQuery.data]);

  const nextRank = React.useMemo<BeltRank | null>(() => {
    if (!currentRank?.nextRankId) return null;
    return rankMap.get(currentRank.nextRankId) ?? null;
  }, [currentRank, rankMap]);

  return {
    currentRank,
    currentRankDate: currentRank ? latestPass!.date.slice(0, 10) : null,
    currentRankVerified: currentRank ? latestPass!.verified : false,
    currentShogo,
    nextRank,
    isPending: historyQuery.isPending || ranksQuery.isPending,
    isError: historyQuery.isError || ranksQuery.isError,
    error: historyQuery.error ?? ranksQuery.error,
  };
}
