import { type MembershipRole } from '@repo/contracts/memberships';

/**
 * Pure rules for grading events, kept apart from the service so they can be
 * tested without the database.
 */

export interface LadderRank {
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
 * The rank after `latestRankId` when the event offers it: the rank's
 * `nextRankId`, which the belt catalogue keeps (as the dashboard's next-rank
 * card does). Null when there is no previous grading, no next rank, or the
 * next rank isn't graded at the event. Levels are not compared: in the kyu
 * system a lower level is the higher rank.
 */
export function suggestNextRank(
  ranks: readonly LadderRank[],
  latestRankId: string | null,
  offered: readonly { id: string }[],
): string | null {
  if (!latestRankId) return null;
  const nextId = ranks.find((r) => r.id === latestRankId)?.nextRankId ?? null;
  return nextId && offered.some((r) => r.id === nextId) ? nextId : null;
}

/**
 * Whether an examiner whose cap is `capRankId` may grade to `rankId`: the cap
 * itself, or any rank before it along the ladder's "next rank" chain (so a
 * cap of 1st dan also covers every kyu rank that leads up to it).
 */
export function rankWithinCap(
  ranks: readonly LadderRank[],
  rankId: string,
  capRankId: string,
): boolean {
  const byId = new Map(ranks.map((r) => [r.id, r]));
  const seen = new Set<string>();
  let current: string | null = rankId;
  while (current && !seen.has(current)) {
    if (current === capRankId) return true;
    seen.add(current);
    current = byId.get(current)?.nextRankId ?? null;
  }
  return false;
}

/**
 * Whether `rankId` is a rank the taidoka holds or one below it: one of the
 * held ranks is reached from it along the ladder's "next rank" chain. A
 * taidoka is never graded to such a rank.
 */
export function heldOrBelow(
  ranks: readonly LadderRank[],
  rankId: string,
  held: ReadonlySet<string>,
): boolean {
  return [...held].some((h) => rankWithinCap(ranks, rankId, h));
}

/**
 * Whether an appointment by `federation` covers an event organised by the
 * organisation whose ancestor chain is `eventAncestors` (`[self, …, root]`):
 * the federation organises the event or is above it, and an international
 * appointment covers every event (plan §9 D2).
 */
export function appointmentCovers(
  federation: { id: string; type: string },
  eventAncestors: readonly string[],
): boolean {
  return federation.type === 'international_federation' || eventAncestors.includes(federation.id);
}

export type ReportDenial =
  | 'GRADING_EVENT_CANCELLED'
  | 'RESULT_BEFORE_GRADING_DATE'
  | 'RESULT_ALREADY_REPORTED'
  | 'NOT_EVENT_EXAMINER'
  | 'CANNOT_GRADE_SELF'
  | 'EXAMINER_CAP_TOO_LOW';

/**
 * Why the actor may not report (or correct) an enrolment's result now, or
 * null when they may (plan §4 "Results"): the event is not cancelled and has
 * taken place; a reported result is corrected only by the examiner who
 * reported it or a sysadmin; otherwise the actor examines at the event, is
 * not the taidoka, and one of their appointments that cover the event has a
 * cap reaching the rank.
 */
export function reportDenial(input: {
  today: string;
  event: { status: string; date: string };
  enrolment: {
    userId: string | null;
    rankId: string;
    result: string | null;
    resultByUserId: string | null;
  };
  actor: { id: string; isSysadmin: boolean };
  isEventExaminer: boolean;
  /** The caps of the actor's active appointments that cover the event. */
  capRankIds: readonly string[];
  ranks: readonly LadderRank[];
}): ReportDenial | null {
  const { today, event, enrolment, actor } = input;
  if (event.status === 'cancelled') return 'GRADING_EVENT_CANCELLED';
  if (today < event.date) return 'RESULT_BEFORE_GRADING_DATE';
  if (enrolment.result !== null) {
    if (actor.isSysadmin) return null;
    if (enrolment.resultByUserId !== actor.id) return 'RESULT_ALREADY_REPORTED';
  }
  if (!input.isEventExaminer) return 'NOT_EVENT_EXAMINER';
  if (enrolment.userId === actor.id) return 'CANNOT_GRADE_SELF';
  const covered = input.capRankIds.some((cap) => rankWithinCap(input.ranks, enrolment.rankId, cap));
  return covered ? null : 'EXAMINER_CAP_TOO_LOW';
}

export type ResolveDenial =
  'CONDITION_RESOLVED' | 'CANNOT_GRADE_SELF' | 'NOT_EVENT_EXAMINER' | 'EXAMINER_CAP_TOO_LOW';

/**
 * Why the actor may not resolve a condition, or null when they may (plan §9
 * D7): it is still active and the actor is not the taidoka; and they are its
 * responsible examiner, a sysadmin, or another examiner of the grading whose
 * cap reaches the rank.
 */
export function resolveDenial(input: {
  condition: { status: string; responsibleExaminerId: string | null };
  enrolment: { userId: string | null; rankId: string };
  actor: { id: string; isSysadmin: boolean };
  isEventExaminer: boolean;
  capRankIds: readonly string[];
  ranks: readonly LadderRank[];
}): ResolveDenial | null {
  const { condition, enrolment, actor } = input;
  if (condition.status !== 'active') return 'CONDITION_RESOLVED';
  if (enrolment.userId === actor.id) return 'CANNOT_GRADE_SELF';
  if (actor.isSysadmin || condition.responsibleExaminerId === actor.id) return null;
  if (!input.isEventExaminer) return 'NOT_EVENT_EXAMINER';
  const covered = input.capRankIds.some((cap) => rankWithinCap(input.ranks, enrolment.rankId, cap));
  return covered ? null : 'EXAMINER_CAP_TOO_LOW';
}

/**
 * A grade as the federations' reports write it: the level and the system,
 * "5 Kyu", "1 Dan", "3 Mon". The no-rank step (level 0) keeps its name
 * ("Mukyu").
 */
export function gradeLabel(rank: {
  level: number;
  rankName: string;
  beltSystemName: string;
}): string {
  return rank.level === 0 ? rank.rankName : `${rank.level} ${rank.beltSystemName}`;
}

/** A rank with what a two-step pass needs to know about it. */
export interface TwoStepRank {
  id: string;
  nextRankId?: string | null | undefined;
  /** The rank's belt system: only kyu and mon grades can pass two steps. */
  system: 'kyu' | 'mon' | 'other';
  /** In the kyu system, the kyu number (3 = 3 kyu); 0 = mukyu. */
  level: number;
  /** The rank's own setting; null = allowed where the rule allows it. */
  twoStepAllowed: boolean | null;
}

/**
 * Whether a taidoka holding `held` may pass two steps: a mon grade, or a kyu
 * grade up to and including 3 kyu (mukyu counts), unless the rank's setting
 * says no. Never from 2 kyu or higher, nor from a dan grade.
 */
export function mayPassTwoSteps(held: TwoStepRank): boolean {
  if (held.system === 'mon') return held.twoStepAllowed ?? true;
  if (held.system === 'kyu') {
    return (held.level === 0 || held.level >= 3) && (held.twoStepAllowed ?? true);
  }
  return false;
}

/**
 * The rank a two-step pass would also register for a grading to
 * `rankId`: the rank after it, when both are kyu or mon grades and the
 * grade the taidoka held before the grading (`heldRankId`; null = none, as
 * mukyu) lets them pass two steps. Null otherwise.
 */
export function twoStepRankId(
  ranks: readonly TwoStepRank[],
  rankId: string,
  heldRankId: string | null,
): string | null {
  const rank = ranks.find((r) => r.id === rankId);
  const next = rank?.nextRankId ? ranks.find((r) => r.id === rank.nextRankId) : undefined;
  if (!rank || !next || rank.system === 'other' || next.system === 'other') return null;
  if (heldRankId !== null) {
    const held = ranks.find((r) => r.id === heldRankId);
    if (!held || !mayPassTwoSteps(held)) return null;
  }
  return next.id;
}
