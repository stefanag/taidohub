import { type MembershipRole } from '@repo/contracts/memberships';

/**
 * Pure rules for grading events, kept apart from the service so they can be
 * tested without the database.
 */

interface LadderRank {
  id: string;
  organisationId?: string | null | undefined;
  systemId: string;
  level: number;
  nextRankId?: string | null | undefined;
}

/** Orgadmins and instructors organise gradings and enrol others (plan §9 D2). */
export function isManagerRole(role: MembershipRole): boolean {
  return role === 'orgadmin' || role === 'instructor';
}

/** Today's date in UTC, `YYYY-MM-DD`. */
export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Enrolment is open for a published event until its closing date, or until
 * the grading date when it has none.
 */
export function enrolmentOpen(
  event: { status: string; date: string; enrolmentClosesOn: string | null },
  today: string,
): boolean {
  if (event.status !== 'published') return false;
  return today <= (event.enrolmentClosesOn ?? event.date);
}

/**
 * The rank ladder of an organisation: the ranks of the nearest organisation
 * up its ancestor chain (`[self, parent, …, root]`) that has its own, else
 * the global ladder (plan §9 D9).
 */
export function ladderFor<T extends LadderRank>(
  ranks: readonly T[],
  ancestorIds: readonly string[],
): T[] {
  for (const id of ancestorIds) {
    const own = ranks.filter((r) => r.organisationId === id);
    if (own.length > 0) return own;
  }
  return ranks.filter((r) => (r.organisationId ?? null) === null);
}

/**
 * The rank after `latestRankId` when the event offers it: the rank's explicit
 * `nextRankId`, else the next level in the same system and ladder. Null when
 * there is no previous grading or the next rank isn't graded at the event.
 */
export function suggestNextRank(
  ranks: readonly LadderRank[],
  latestRankId: string | null,
  offered: readonly { id: string }[],
): string | null {
  if (!latestRankId) return null;
  const latest = ranks.find((r) => r.id === latestRankId);
  if (!latest) return null;
  let nextId = latest.nextRankId ?? null;
  if (!nextId) {
    const above = ranks
      .filter(
        (r) =>
          r.systemId === latest.systemId &&
          (r.organisationId ?? null) === (latest.organisationId ?? null) &&
          r.level > latest.level,
      )
      .sort((a, b) => a.level - b.level);
    nextId = above[0]?.id ?? null;
  }
  return nextId && offered.some((r) => r.id === nextId) ? nextId : null;
}
