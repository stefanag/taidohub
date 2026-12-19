import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, eq, inArray, isNotNull, isNull, lt, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import {
  DRIZZLE,
  type DrizzleDb,
  type DrizzleExecutor,
} from '../../infrastructure/database/client.js';
import {
  beltRanks,
  type DbGradingGuestApplication,
  gradingConditions,
  gradingEnrolments,
  gradingEvents,
  gradingGuestApplications,
  organisations,
  user,
} from '../../infrastructure/database/schema/index.js';

import { type Names, type RankSummary } from './grading-events.repository.js';

export type GuestStatus = DbGradingGuestApplication['status'];

export interface GuestApplicationRow extends DbGradingGuestApplication {
  rank: RankSummary;
  heldRank: RankSummary | null;
  club: (Names & { id: string }) | null;
  decidedByName: string | null;
}

/** An approved guest grading that a user with the same email can attach. */
export interface GuestClaimRow {
  application: DbGradingGuestApplication;
  enrolment: {
    id: string;
    userId: string | null;
    result: 'fail' | 'pass' | 'conditional_pass' | null;
    rankId: string;
    twoStepRankId: string | null;
    resultByUserId: string | null;
    examinerName: string | null;
  };
  conditionStatus: 'active' | 'fulfilled' | 'not_fulfilled' | null;
  conditionResolvedBy: string | null;
}

const heldRank = alias(beltRanks, 'guest_held_rank');

const rankColumns = {
  id: beltRanks.id,
  systemId: beltRanks.systemId,
  level: beltRanks.level,
  nameRomaji: beltRanks.nameRomaji,
  nameEn: beltRanks.nameEn,
  nameSv: beltRanks.nameSv,
  nameFi: beltRanks.nameFi,
};
const heldRankColumns = {
  id: heldRank.id,
  systemId: heldRank.systemId,
  level: heldRank.level,
  nameRomaji: heldRank.nameRomaji,
  nameEn: heldRank.nameEn,
  nameSv: heldRank.nameSv,
  nameFi: heldRank.nameFi,
};
const guestClub = alias(organisations, 'guest_club');
const decider = alias(user, 'guest_decider');

/**
 * Guest applications to gradings through the shared link
 * (plan 2026-12-19-guest-grading-enrolment). Tokens are looked up by their
 * SHA-256 hash; the clear tokens exist only in the guest's emails.
 */
@Injectable()
export class GradingGuestRepository {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {}

  transaction<T>(fn: (tx: DrizzleExecutor) => Promise<T>): Promise<T> {
    return this.db.transaction(fn);
  }

  async eventIdForLinkToken(token: string): Promise<string | null> {
    const [row] = await this.db
      .select({ id: gradingEvents.id })
      .from(gradingEvents)
      .where(eq(gradingEvents.guestLinkToken, token))
      .limit(1);
    return row?.id ?? null;
  }

  async setLinkToken(
    eventId: string,
    token: string | null,
    tx: DrizzleExecutor = this.db,
  ): Promise<void> {
    await tx
      .update(gradingEvents)
      .set({ guestLinkToken: token, updatedAt: new Date() })
      .where(eq(gradingEvents.id, eventId));
  }

  async linkTokens(eventIds: readonly string[]): Promise<Map<string, string | null>> {
    if (eventIds.length === 0) return new Map();
    const rows = await this.db
      .select({ id: gradingEvents.id, token: gradingEvents.guestLinkToken })
      .from(gradingEvents)
      .where(inArray(gradingEvents.id, [...eventIds]));
    return new Map(rows.map((r) => [r.id, r.token]));
  }

  /** The ranks of the given ladders, lowest first. */
  async ladderRanks(systemIds: readonly string[]): Promise<RankSummary[]> {
    if (systemIds.length === 0) return [];
    return this.db
      .select(rankColumns)
      .from(beltRanks)
      .where(inArray(beltRanks.systemId, [...systemIds]))
      .orderBy(asc(beltRanks.level));
  }

  async insert(
    values: Omit<
      typeof gradingGuestApplications.$inferInsert,
      'id' | 'createdAt' | 'status' | 'confirmedAt'
    >,
  ): Promise<string> {
    const [row] = await this.db
      .insert(gradingGuestApplications)
      .values(values)
      .returning({ id: gradingGuestApplications.id });
    return row!.id;
  }

  /** The open (unconfirmed, pending or approved) application of this email at the event. */
  async findOpen(eventId: string, email: string): Promise<DbGradingGuestApplication | null> {
    const [row] = await this.db
      .select()
      .from(gradingGuestApplications)
      .where(
        and(
          eq(gradingGuestApplications.eventId, eventId),
          eq(gradingGuestApplications.email, email),
          inArray(gradingGuestApplications.status, ['unconfirmed', 'pending', 'approved']),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  private select(tx: DrizzleExecutor) {
    return tx
      .select({
        application: gradingGuestApplications,
        rank: rankColumns,
        heldRank: heldRankColumns,
        club: {
          id: guestClub.id,
          nameEn: guestClub.nameEn,
          nameSv: guestClub.nameSv,
          nameFi: guestClub.nameFi,
        },
        decidedByName: decider.name,
      })
      .from(gradingGuestApplications)
      .innerJoin(beltRanks, eq(beltRanks.id, gradingGuestApplications.rankId))
      .leftJoin(heldRank, eq(heldRank.id, gradingGuestApplications.heldRankId))
      .leftJoin(guestClub, eq(guestClub.id, gradingGuestApplications.clubOrganisationId))
      .leftJoin(decider, eq(decider.id, gradingGuestApplications.decidedByUserId));
  }

  private static toRow(r: {
    application: DbGradingGuestApplication;
    rank: RankSummary;
    heldRank: RankSummary | null;
    club: (Names & { id: string }) | null;
    decidedByName: string | null;
  }): GuestApplicationRow {
    return {
      ...r.application,
      rank: r.rank,
      heldRank: r.heldRank?.id ? r.heldRank : null,
      club: r.club?.id ? r.club : null,
      decidedByName: r.decidedByName,
    };
  }

  async findById(id: string, tx: DrizzleExecutor = this.db): Promise<GuestApplicationRow | null> {
    const [row] = await this.select(tx).where(eq(gradingGuestApplications.id, id)).limit(1);
    return row ? GradingGuestRepository.toRow(row) : null;
  }

  async findByConfirmHash(hash: string): Promise<GuestApplicationRow | null> {
    const [row] = await this.select(this.db)
      .where(eq(gradingGuestApplications.confirmTokenHash, hash))
      .limit(1);
    return row ? GradingGuestRepository.toRow(row) : null;
  }

  async findByManageHash(hash: string): Promise<GuestApplicationRow | null> {
    const [row] = await this.select(this.db)
      .where(eq(gradingGuestApplications.manageTokenHash, hash))
      .limit(1);
    return row ? GradingGuestRepository.toRow(row) : null;
  }

  async findByEnrolment(
    enrolmentId: string,
    tx: DrizzleExecutor = this.db,
  ): Promise<GuestApplicationRow | null> {
    const [row] = await this.select(tx)
      .where(eq(gradingGuestApplications.enrolmentId, enrolmentId))
      .limit(1);
    return row ? GradingGuestRepository.toRow(row) : null;
  }

  /** The event's applications an examiner sees: confirmed ones, newest first within a status. */
  async listForEvent(eventId: string): Promise<GuestApplicationRow[]> {
    const rows = await this.select(this.db)
      .where(
        and(
          eq(gradingGuestApplications.eventId, eventId),
          isNotNull(gradingGuestApplications.confirmedAt),
        ),
      )
      .orderBy(asc(gradingGuestApplications.createdAt));
    return rows.map(GradingGuestRepository.toRow);
  }

  async countPending(eventIds: readonly string[]): Promise<Map<string, number>> {
    if (eventIds.length === 0) return new Map();
    const rows = await this.db
      .select({ eventId: gradingGuestApplications.eventId, n: count() })
      .from(gradingGuestApplications)
      .where(
        and(
          inArray(gradingGuestApplications.eventId, [...eventIds]),
          eq(gradingGuestApplications.status, 'pending'),
        ),
      )
      .groupBy(gradingGuestApplications.eventId);
    return new Map(rows.map((r) => [r.eventId, Number(r.n)]));
  }

  /**
   * Moves an application from one status to the next, only if it still has
   * the expected one: a concurrent decision updates nothing and gets false.
   */
  async transition(
    id: string,
    from: readonly GuestStatus[],
    patch: Partial<typeof gradingGuestApplications.$inferInsert>,
    tx: DrizzleExecutor = this.db,
  ): Promise<boolean> {
    const rows = await tx
      .update(gradingGuestApplications)
      .set(patch)
      .where(
        and(
          eq(gradingGuestApplications.id, id),
          inArray(gradingGuestApplications.status, [...from]),
        ),
      )
      .returning({ id: gradingGuestApplications.id });
    return rows.length > 0;
  }

  async update(
    id: string,
    patch: Partial<typeof gradingGuestApplications.$inferInsert>,
    tx: DrizzleExecutor = this.db,
  ): Promise<void> {
    await tx.update(gradingGuestApplications).set(patch).where(eq(gradingGuestApplications.id, id));
  }

  /** The approved guest enrolment, with the person written on it for lists and reports. */
  async insertGuestEnrolment(
    tx: DrizzleExecutor,
    values: {
      eventId: string;
      rankId: string;
      enrolledByUserId: string;
      taidokaName: string;
      taidokaFirstName: string;
      taidokaLastName: string;
      taidokaBirthDate: string;
      taidokaSex: string;
      clubOrganisationId: string | null;
      clubName: string | null;
    },
  ): Promise<string> {
    const [row] = await tx
      .insert(gradingEnrolments)
      .values({ ...values, userId: null })
      .returning({ id: gradingEnrolments.id });
    return row!.id;
  }

  async withdrawEnrolment(tx: DrizzleExecutor, enrolmentId: string): Promise<void> {
    await tx
      .update(gradingEnrolments)
      .set({ withdrawnAt: new Date(), withdrawnByUserId: null })
      .where(and(eq(gradingEnrolments.id, enrolmentId), isNull(gradingEnrolments.withdrawnAt)));
  }

  /** Approved, not yet attached guest gradings with this email, for its verified owner. */
  async claimable(email: string): Promise<GuestClaimRow[]> {
    const rows = await this.db
      .select({
        application: gradingGuestApplications,
        enrolment: {
          id: gradingEnrolments.id,
          userId: gradingEnrolments.userId,
          result: gradingEnrolments.result,
          rankId: gradingEnrolments.rankId,
          twoStepRankId: gradingEnrolments.twoStepRankId,
          resultByUserId: gradingEnrolments.resultByUserId,
          examinerName: gradingEnrolments.examinerName,
        },
        conditionStatus: gradingConditions.status,
        conditionResolvedBy: gradingConditions.resolvedByUserId,
      })
      .from(gradingGuestApplications)
      .innerJoin(gradingEnrolments, eq(gradingEnrolments.id, gradingGuestApplications.enrolmentId))
      .leftJoin(gradingConditions, eq(gradingConditions.enrolmentId, gradingEnrolments.id))
      .where(
        and(
          eq(gradingGuestApplications.email, email),
          eq(gradingGuestApplications.status, 'approved'),
          isNull(gradingEnrolments.userId),
          isNull(gradingEnrolments.withdrawnAt),
        ),
      )
      .orderBy(asc(gradingGuestApplications.createdAt));
    return rows;
  }

  /** Attaches the guest enrolment to the account; false if someone else already did. */
  async attach(tx: DrizzleExecutor, enrolmentId: string, userId: string): Promise<boolean> {
    const rows = await tx
      .update(gradingEnrolments)
      .set({ userId })
      .where(and(eq(gradingEnrolments.id, enrolmentId), isNull(gradingEnrolments.userId)))
      .returning({ id: gradingEnrolments.id });
    return rows.length > 0;
  }

  async setRankHistory(
    tx: DrizzleExecutor,
    enrolmentId: string,
    ids: { rankHistoryId?: string | null; twoStepRankHistoryId?: string | null },
  ): Promise<void> {
    await tx.update(gradingEnrolments).set(ids).where(eq(gradingEnrolments.id, enrolmentId));
  }

  /**
   * Erases what is kept only to reach the guest: email and tokens 12 months
   * after the grading, and unconfirmed applications whose link expired.
   */
  async eraseExpired(
    gradingBefore: string,
    now: Date,
  ): Promise<{ erased: number; removed: number }> {
    const removed = await this.db
      .delete(gradingGuestApplications)
      .where(
        and(
          eq(gradingGuestApplications.status, 'unconfirmed'),
          lt(gradingGuestApplications.confirmExpiresAt, now),
        ),
      )
      .returning({ id: gradingGuestApplications.id });
    const erased = await this.db
      .update(gradingGuestApplications)
      .set({ email: null, confirmTokenHash: null, manageTokenHash: null, erasedAt: now })
      .where(
        and(
          isNull(gradingGuestApplications.erasedAt),
          inArray(
            gradingGuestApplications.eventId,
            this.db
              .select({ id: gradingEvents.id })
              .from(gradingEvents)
              .where(lt(gradingEvents.date, gradingBefore)),
          ),
        ),
      )
      .returning({ id: gradingGuestApplications.id });
    return { erased: erased.length, removed: removed.length };
  }

  /** Clears what the claim made unnecessary: the guest's email and tokens. */
  async forgetContact(tx: DrizzleExecutor, id: string): Promise<void> {
    await tx
      .update(gradingGuestApplications)
      .set({ email: null, confirmTokenHash: null, manageTokenHash: null, erasedAt: sql`now()` })
      .where(eq(gradingGuestApplications.id, id));
  }
}
