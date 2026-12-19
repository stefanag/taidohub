import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  or,
  sql,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import {
  DRIZZLE,
  type DrizzleDb,
  type DrizzleExecutor,
} from '../../infrastructure/database/client.js';
import {
  beltRanks,
  type DbGradingEnrolment,
  type DbGradingEvent,
  type DbNewGradingEvent,
  beltSystems,
  type DbGradingCondition,
  gradingConditions,
  gradingEnrolments,
  gradingEventExaminers,
  gradingEventRanks,
  gradingEvents,
  gradingGuestApplications,
  organisationMembership,
  organisations,
  user,
  userProfile,
} from '../../infrastructure/database/schema/index.js';

import { gradeLabel } from './grading-events.rules.js';

export type OrganisationType = 'international_federation' | 'national_federation' | 'club';

export interface Names {
  nameEn: string;
  nameSv: string;
  nameFi: string;
}

export interface OrganisationSummary extends Names {
  id: string;
  type: OrganisationType;
}

export interface RankSummary extends Names {
  id: string;
  systemId: string;
  level: number;
  nameRomaji: string;
}

export interface EventRow extends DbGradingEvent {
  organisation: OrganisationSummary;
}

export interface EventRankRow extends RankSummary {
  eventId: string;
}

export interface EnrolmentRow extends DbGradingEnrolment {
  userName: string | null;
  userEmail: string | null;
  rank: RankSummary;
  /** The first club the taidoka is a member of (a guest's chosen club), for display. */
  club: Names | null;
  /** Enrolled through the shared link without an account (plan 2026-12-19). */
  guestApplicationId: string | null;
  /** The rank a guest said they hold. */
  guestHeldRankId: string | null;
}

export interface EventExaminerRow {
  eventId: string;
  userId: string;
  name: string | null;
  isHead: boolean;
}

/** The result columns of an enrolment, written when a result is reported or corrected. */
export interface ResultPatch {
  result: 'fail' | 'pass' | 'conditional_pass' | null;
  resultByUserId: string | null;
  resultAt: Date | null;
  rankHistoryId: string | null;
  twoStepRankId: string | null;
  twoStepRankHistoryId: string | null;
  /** The approved protocol the result was reported on. */
  protocolId: string | null;
  taidokaName: string | null;
  taidokaFirstName: string | null;
  taidokaLastName: string | null;
  taidokaBirthDate: string | null;
  taidokaSex: string | null;
  clubOrganisationId: string | null;
  clubName: string | null;
  rankName: string | null;
  beltSystemName: string | null;
  examinerName: string | null;
  appliedGrade: string | null;
  resultGrade: string | null;
  score: number | null;
}

/** What the result snapshot records about the taidoka and the rank. */
export interface SnapshotSource {
  name: string | null;
  firstName: string | null;
  lastName: string | null;
  birthDate: string | null;
  sex: string | null;
  club: { id: string; nameEn: string } | null;
  rankName: string;
  beltSystemName: string;
  /** The rank graded to, as the federation reports write it ("5 Kyu"). */
  resultGrade: string;
  /** The rank held before, likewise; null when none. */
  appliedGrade: string | null;
}

export interface ConditionRow extends DbGradingCondition {
  responsibleExaminerName: string | null;
  resolvedByName: string | null;
}

export interface ConditionListRow {
  condition: ConditionRow;
  enrolmentId: string;
  enrolmentUserId: string | null;
  enrolmentRankId: string;
  taidokaName: string | null;
  rank: RankSummary;
  event: { id: string; date: string; title: string | null; organisation: OrganisationSummary };
}

const responsible = alias(user, 'responsible_examiner');
const resolver = alias(user, 'condition_resolver');
/**
 * The taidoka's club as it is now, for its SB&K number in the reports: the
 * number belongs to the club, not the grading, so it is not snapshotted.
 */
const reportClub = alias(organisations, 'report_club');

export interface ReportRow {
  enrolmentId: string;
  eventId: string;
  taidokaName: string | null;
  taidokaFirstName: string | null;
  taidokaLastName: string | null;
  taidokaBirthDate: string | null;
  taidokaSex: string | null;
  appliedGrade: string | null;
  resultGrade: string | null;
  score: number | null;
  clubName: string | null;
  /** The club's current SB&K number (Swedish clubs), or null. */
  clubSbkId: string | null;
  location: string | null;
  date: string;
}

export interface MemberRow {
  userId: string;
  name: string | null;
  email: string;
  organisation: OrganisationSummary;
}

const rankColumns = {
  id: beltRanks.id,
  systemId: beltRanks.systemId,
  level: beltRanks.level,
  nameRomaji: beltRanks.nameRomaji,
  nameEn: beltRanks.nameEn,
  nameSv: beltRanks.nameSv,
  nameFi: beltRanks.nameFi,
};

/** The only file in the grading-events module that touches Drizzle. */
@Injectable()
export class GradingEventsRepository {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {}

  transaction<T>(fn: (tx: DrizzleExecutor) => Promise<T>): Promise<T> {
    return this.db.transaction(fn);
  }

  private eventSelect(tx: DrizzleExecutor) {
    return tx
      .select({
        event: gradingEvents,
        organisation: {
          id: organisations.id,
          type: organisations.type,
          nameEn: organisations.nameEn,
          nameSv: organisations.nameSv,
          nameFi: organisations.nameFi,
        },
      })
      .from(gradingEvents)
      .innerJoin(organisations, eq(organisations.id, gradingEvents.organisationId));
  }

  private static toEventRow(r: {
    event: DbGradingEvent;
    organisation: OrganisationSummary;
  }): EventRow {
    return { ...r.event, organisation: r.organisation };
  }

  /** Events on or after `from` (soonest first), or before it (newest first). */
  async listEvents(when: 'upcoming' | 'past', today: string): Promise<EventRow[]> {
    const rows =
      when === 'upcoming'
        ? await this.eventSelect(this.db)
            .where(gte(gradingEvents.date, today))
            .orderBy(asc(gradingEvents.date), asc(gradingEvents.startsAt))
        : await this.eventSelect(this.db)
            .where(lt(gradingEvents.date, today))
            .orderBy(desc(gradingEvents.date), desc(gradingEvents.startsAt));
    return rows.map(GradingEventsRepository.toEventRow);
  }

  async findEvent(id: string, tx: DrizzleExecutor = this.db): Promise<EventRow | null> {
    const [row] = await this.eventSelect(tx).where(eq(gradingEvents.id, id)).limit(1);
    return row ? GradingEventsRepository.toEventRow(row) : null;
  }

  async ranksForEvents(eventIds: readonly string[]): Promise<EventRankRow[]> {
    if (eventIds.length === 0) return [];
    return this.db
      .select({ eventId: gradingEventRanks.eventId, ...rankColumns })
      .from(gradingEventRanks)
      .innerJoin(beltRanks, eq(beltRanks.id, gradingEventRanks.rankId))
      .where(inArray(gradingEventRanks.eventId, [...eventIds]))
      .orderBy(asc(beltRanks.level));
  }

  async activeEnrolmentCounts(eventIds: readonly string[]): Promise<Map<string, number>> {
    if (eventIds.length === 0) return new Map();
    const rows = await this.db
      .select({ eventId: gradingEnrolments.eventId, n: count() })
      .from(gradingEnrolments)
      .where(
        and(
          inArray(gradingEnrolments.eventId, [...eventIds]),
          isNull(gradingEnrolments.withdrawnAt),
        ),
      )
      .groupBy(gradingEnrolments.eventId);
    return new Map(rows.map((r) => [r.eventId, Number(r.n)]));
  }

  /** Every enrolment ever made for the event, withdrawn ones included. */
  async countAllEnrolments(eventId: string, tx: DrizzleExecutor = this.db): Promise<number> {
    const [row] = await tx
      .select({ n: count() })
      .from(gradingEnrolments)
      .where(eq(gradingEnrolments.eventId, eventId));
    return Number(row?.n ?? 0);
  }

  async insertEvent(tx: DrizzleExecutor, values: DbNewGradingEvent): Promise<DbGradingEvent> {
    const [row] = await tx.insert(gradingEvents).values(values).returning();
    return row!;
  }

  async updateEvent(
    tx: DrizzleExecutor,
    id: string,
    patch: Partial<DbNewGradingEvent>,
  ): Promise<void> {
    await tx
      .update(gradingEvents)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(gradingEvents.id, id));
  }

  async deleteEvent(tx: DrizzleExecutor, id: string): Promise<void> {
    await tx.delete(gradingEvents).where(eq(gradingEvents.id, id));
  }

  async replaceRanks(
    tx: DrizzleExecutor,
    eventId: string,
    rankIds: readonly string[],
  ): Promise<void> {
    await tx.delete(gradingEventRanks).where(eq(gradingEventRanks.eventId, eventId));
    if (rankIds.length > 0) {
      await tx.insert(gradingEventRanks).values(rankIds.map((rankId) => ({ eventId, rankId })));
    }
  }

  private enrolmentSelect(tx: DrizzleExecutor) {
    const club = sql<Names | null>`CASE WHEN ${gradingGuestApplications.id} IS NOT NULL
      AND ${gradingEnrolments.userId} IS NULL THEN (
      SELECT json_build_object('nameEn', o.name_en, 'nameSv', o.name_sv, 'nameFi', o.name_fi)
      FROM ${organisations} o WHERE o.id = ${gradingEnrolments.clubOrganisationId}
    ) ELSE (
      SELECT json_build_object('nameEn', o.name_en, 'nameSv', o.name_sv, 'nameFi', o.name_fi)
      FROM ${organisationMembership} m
      JOIN ${organisations} o ON o.id = m.organisation_id
      WHERE m.user_id = ${gradingEnrolments.userId} AND o.type = 'club'
      ORDER BY o.name_en LIMIT 1
    ) END`;
    // A guest has no account: their name is the one written on the enrolment.
    const userName = sql<
      string | null
    >`coalesce(${user.name}, CASE WHEN ${gradingGuestApplications.id} IS NOT NULL THEN ${gradingEnrolments.taidokaName} END)`;
    return tx
      .select({
        enrolment: gradingEnrolments,
        userName,
        userEmail: user.email,
        rank: rankColumns,
        club,
        guestApplicationId: gradingGuestApplications.id,
        guestHeldRankId: gradingGuestApplications.heldRankId,
      })
      .from(gradingEnrolments)
      .leftJoin(user, eq(user.id, gradingEnrolments.userId))
      .leftJoin(
        gradingGuestApplications,
        eq(gradingGuestApplications.enrolmentId, gradingEnrolments.id),
      )
      .innerJoin(beltRanks, eq(beltRanks.id, gradingEnrolments.rankId));
  }

  private static toEnrolmentRow(r: {
    enrolment: DbGradingEnrolment;
    userName: string | null;
    userEmail: string | null;
    rank: RankSummary;
    club: Names | null;
    guestApplicationId: string | null;
    guestHeldRankId: string | null;
  }): EnrolmentRow {
    return {
      ...r.enrolment,
      userName: r.userName,
      userEmail: r.userEmail,
      rank: r.rank,
      club: r.club,
      guestApplicationId: r.guestApplicationId,
      guestHeldRankId: r.guestHeldRankId,
    };
  }

  async activeEnrolmentsForEvent(eventId: string): Promise<EnrolmentRow[]> {
    const rows = await this.enrolmentSelect(this.db)
      .where(and(eq(gradingEnrolments.eventId, eventId), isNull(gradingEnrolments.withdrawnAt)))
      .orderBy(asc(sql`coalesce(${user.name}, ${gradingEnrolments.taidokaName})`), asc(user.email));
    return rows.map(GradingEventsRepository.toEnrolmentRow);
  }

  async activeEnrolmentsForUser(
    userId: string,
    eventIds: readonly string[],
  ): Promise<EnrolmentRow[]> {
    if (eventIds.length === 0) return [];
    const rows = await this.enrolmentSelect(this.db).where(
      and(
        eq(gradingEnrolments.userId, userId),
        inArray(gradingEnrolments.eventId, [...eventIds]),
        isNull(gradingEnrolments.withdrawnAt),
      ),
    );
    return rows.map(GradingEventsRepository.toEnrolmentRow);
  }

  async findEnrolment(id: string, tx: DrizzleExecutor = this.db): Promise<EnrolmentRow | null> {
    const [row] = await this.enrolmentSelect(tx).where(eq(gradingEnrolments.id, id)).limit(1);
    return row ? GradingEventsRepository.toEnrolmentRow(row) : null;
  }

  async insertEnrolment(
    tx: DrizzleExecutor,
    values: { eventId: string; userId: string; rankId: string; enrolledByUserId: string },
  ): Promise<string> {
    const [row] = await tx
      .insert(gradingEnrolments)
      .values(values)
      .returning({ id: gradingEnrolments.id });
    return row!.id;
  }

  async withdrawEnrolment(tx: DrizzleExecutor, id: string, byUserId: string): Promise<void> {
    await tx
      .update(gradingEnrolments)
      .set({ withdrawnAt: new Date(), withdrawnByUserId: byUserId })
      .where(and(eq(gradingEnrolments.id, id), isNull(gradingEnrolments.withdrawnAt)));
  }

  async examinersForEvents(eventIds: readonly string[]): Promise<EventExaminerRow[]> {
    if (eventIds.length === 0) return [];
    return this.db
      .select({
        eventId: gradingEventExaminers.eventId,
        userId: gradingEventExaminers.userId,
        name: user.name,
        isHead: gradingEventExaminers.isHead,
      })
      .from(gradingEventExaminers)
      .innerJoin(user, eq(user.id, gradingEventExaminers.userId))
      .where(inArray(gradingEventExaminers.eventId, [...eventIds]))
      .orderBy(desc(gradingEventExaminers.isHead), asc(user.name));
  }

  /** The events the user examines at. */
  async eventIdsExaminedBy(userId: string): Promise<Set<string>> {
    const rows = await this.db
      .select({ eventId: gradingEventExaminers.eventId })
      .from(gradingEventExaminers)
      .where(eq(gradingEventExaminers.userId, userId));
    return new Set(rows.map((r) => r.eventId));
  }

  async replaceExaminers(
    tx: DrizzleExecutor,
    eventId: string,
    examiners: readonly { userId: string; isHead: boolean }[],
  ): Promise<void> {
    await tx.delete(gradingEventExaminers).where(eq(gradingEventExaminers.eventId, eventId));
    if (examiners.length > 0) {
      await tx
        .insert(gradingEventExaminers)
        .values(examiners.map((e) => ({ eventId, userId: e.userId, isHead: e.isHead })));
    }
  }

  /** Enrolments of the event with a reported result. */
  async countResults(eventId: string, tx: DrizzleExecutor = this.db): Promise<number> {
    const [row] = await tx
      .select({ n: count() })
      .from(gradingEnrolments)
      .where(and(eq(gradingEnrolments.eventId, eventId), isNotNull(gradingEnrolments.result)));
    return Number(row?.n ?? 0);
  }

  async setResult(tx: DrizzleExecutor, enrolmentId: string, patch: ResultPatch): Promise<void> {
    await tx.update(gradingEnrolments).set(patch).where(eq(gradingEnrolments.id, enrolmentId));
  }

  private conditionSelect(tx: DrizzleExecutor) {
    return tx
      .select({
        condition: gradingConditions,
        responsibleExaminerName: responsible.name,
        resolvedByName: resolver.name,
      })
      .from(gradingConditions)
      .leftJoin(responsible, eq(responsible.id, gradingConditions.responsibleExaminerId))
      .leftJoin(resolver, eq(resolver.id, gradingConditions.resolvedByUserId));
  }

  private static toConditionRow(r: {
    condition: DbGradingCondition;
    responsibleExaminerName: string | null;
    resolvedByName: string | null;
  }): ConditionRow {
    return {
      ...r.condition,
      responsibleExaminerName: r.responsibleExaminerName,
      resolvedByName: r.resolvedByName,
    };
  }

  async conditionsForEnrolments(
    enrolmentIds: readonly string[],
  ): Promise<Map<string, ConditionRow>> {
    if (enrolmentIds.length === 0) return new Map();
    const rows = await this.conditionSelect(this.db).where(
      inArray(gradingConditions.enrolmentId, [...enrolmentIds]),
    );
    return new Map(
      rows.map((r) => [r.condition.enrolmentId, GradingEventsRepository.toConditionRow(r)]),
    );
  }

  async findCondition(id: string, tx: DrizzleExecutor = this.db): Promise<ConditionRow | null> {
    const [row] = await this.conditionSelect(tx).where(eq(gradingConditions.id, id)).limit(1);
    return row ? GradingEventsRepository.toConditionRow(row) : null;
  }

  async insertCondition(
    tx: DrizzleExecutor,
    values: {
      enrolmentId: string;
      description: string;
      deadline: string;
      responsibleExaminerId: string;
    },
  ): Promise<string> {
    const [row] = await tx
      .insert(gradingConditions)
      .values(values)
      .returning({ id: gradingConditions.id });
    return row!.id;
  }

  /** Removes an active condition when its result is corrected. */
  async deleteActiveCondition(tx: DrizzleExecutor, enrolmentId: string): Promise<void> {
    await tx
      .delete(gradingConditions)
      .where(
        and(eq(gradingConditions.enrolmentId, enrolmentId), eq(gradingConditions.status, 'active')),
      );
  }

  async resolveCondition(
    tx: DrizzleExecutor,
    id: string,
    patch: { status: 'fulfilled' | 'not_fulfilled'; resolvedByUserId: string; note: string | null },
  ): Promise<void> {
    await tx
      .update(gradingConditions)
      .set({
        status: patch.status,
        resolvedByUserId: patch.resolvedByUserId,
        resolvedAt: new Date(),
        resolutionNote: patch.note,
      })
      .where(and(eq(gradingConditions.id, id), eq(gradingConditions.status, 'active')));
  }

  async setRankHistory(
    tx: DrizzleExecutor,
    enrolmentId: string,
    rankHistoryId: string,
  ): Promise<void> {
    await tx
      .update(gradingEnrolments)
      .set({ rankHistoryId })
      .where(eq(gradingEnrolments.id, enrolmentId));
  }

  /**
   * Active conditions, soonest deadline first: those `responsibleId` follows
   * up, or those of `taidokaId`'s own enrolments.
   */
  async listActiveConditions(
    by: { responsibleId: string } | { taidokaId: string },
  ): Promise<ConditionListRow[]> {
    const taidoka = alias(user, 'condition_taidoka');
    const rows = await this.db
      .select({
        condition: gradingConditions,
        responsibleExaminerName: responsible.name,
        resolvedByName: resolver.name,
        enrolmentId: gradingEnrolments.id,
        enrolmentUserId: gradingEnrolments.userId,
        enrolmentRankId: gradingEnrolments.rankId,
        taidokaName: sql<
          string | null
        >`coalesce(${taidoka.name}, ${gradingEnrolments.taidokaName})`,
        rank: rankColumns,
        event: {
          id: gradingEvents.id,
          date: gradingEvents.date,
          title: gradingEvents.title,
        },
        organisation: {
          id: organisations.id,
          type: organisations.type,
          nameEn: organisations.nameEn,
          nameSv: organisations.nameSv,
          nameFi: organisations.nameFi,
        },
      })
      .from(gradingConditions)
      .innerJoin(gradingEnrolments, eq(gradingEnrolments.id, gradingConditions.enrolmentId))
      .innerJoin(gradingEvents, eq(gradingEvents.id, gradingEnrolments.eventId))
      .innerJoin(organisations, eq(organisations.id, gradingEvents.organisationId))
      .innerJoin(beltRanks, eq(beltRanks.id, gradingEnrolments.rankId))
      .leftJoin(taidoka, eq(taidoka.id, gradingEnrolments.userId))
      .leftJoin(responsible, eq(responsible.id, gradingConditions.responsibleExaminerId))
      .leftJoin(resolver, eq(resolver.id, gradingConditions.resolvedByUserId))
      .where(
        and(
          eq(gradingConditions.status, 'active'),
          'responsibleId' in by
            ? eq(gradingConditions.responsibleExaminerId, by.responsibleId)
            : eq(gradingEnrolments.userId, by.taidokaId),
        ),
      )
      .orderBy(asc(gradingConditions.deadline));
    return rows.map((r) => ({
      condition: GradingEventsRepository.toConditionRow(r),
      enrolmentId: r.enrolmentId,
      enrolmentUserId: r.enrolmentUserId,
      enrolmentRankId: r.enrolmentRankId,
      taidokaName: r.taidokaName,
      rank: r.rank,
      event: { ...r.event, organisation: r.organisation },
    }));
  }

  /**
   * The taidoka's name, birth date and club (the first club they are a member
   * of, as the enrolment list shows it) and the rank's names, for the result
   * snapshot.
   */
  async snapshotSource(
    tx: DrizzleExecutor,
    userId: string | null,
    rankId: string,
    appliedRankId: string | null,
    /** The rank the taidoka was graded to, when not `rankId` (a two-step pass). */
    resultRankId: string = rankId,
    /** A guest (plan 2026-12-19): the person and club come from their application. */
    guestApplicationId: string | null = null,
  ): Promise<SnapshotSource> {
    const grade = async (id: string) => {
      const [r] = await tx
        .select({
          rankName: beltRanks.nameRomaji,
          level: beltRanks.level,
          beltSystemName: beltSystems.nameEn,
        })
        .from(beltRanks)
        .innerJoin(beltSystems, eq(beltSystems.id, beltRanks.systemId))
        .where(eq(beltRanks.id, id))
        .limit(1);
      return r;
    };
    const rank = await grade(rankId);
    const result = resultRankId === rankId ? rank : await grade(resultRankId);
    const applied = appliedRankId ? await grade(appliedRankId) : undefined;
    let person: {
      name: string | null;
      firstName: string | null;
      lastName: string | null;
      birthDate: string | null;
      sex: string | null;
    } = { name: null, firstName: null, lastName: null, birthDate: null, sex: null };
    let club: SnapshotSource['club'] = null;
    if (userId) {
      const [p] = await tx
        .select({
          name: user.name,
          firstName: userProfile.firstName,
          lastName: userProfile.lastName,
          birthDate: userProfile.dateOfBirth,
          sex: userProfile.sex,
        })
        .from(user)
        .leftJoin(userProfile, eq(userProfile.userId, user.id))
        .where(eq(user.id, userId))
        .limit(1);
      if (p) person = p;
      const [c] = await tx
        .select({ id: organisations.id, nameEn: organisations.nameEn })
        .from(organisationMembership)
        .innerJoin(organisations, eq(organisations.id, organisationMembership.organisationId))
        .where(and(eq(organisationMembership.userId, userId), eq(organisations.type, 'club')))
        .orderBy(asc(organisations.nameEn))
        .limit(1);
      club = c ?? null;
    } else if (guestApplicationId) {
      const [g] = await tx
        .select({
          firstName: gradingGuestApplications.firstName,
          lastName: gradingGuestApplications.lastName,
          birthDate: gradingGuestApplications.birthDate,
          sex: gradingGuestApplications.sex,
          clubId: organisations.id,
          clubName: organisations.nameEn,
        })
        .from(gradingGuestApplications)
        .leftJoin(organisations, eq(organisations.id, gradingGuestApplications.clubOrganisationId))
        .where(eq(gradingGuestApplications.id, guestApplicationId))
        .limit(1);
      if (g) {
        person = {
          name: `${g.firstName} ${g.lastName}`,
          firstName: g.firstName,
          lastName: g.lastName,
          birthDate: g.birthDate,
          sex: g.sex,
        };
        club = g.clubId && g.clubName ? { id: g.clubId, nameEn: g.clubName } : null;
      }
    }
    return {
      ...person,
      club,
      rankName: rank?.rankName ?? '',
      beltSystemName: rank?.beltSystemName ?? '',
      resultGrade: result ? gradeLabel(result) : '',
      appliedGrade: applied ? gradeLabel(applied) : null,
    };
  }

  /** The organisation and every organisation below it. */
  async subtreeIds(rootOrganisationId: string): Promise<string[]> {
    const rows = await this.db.execute<{ id: string }>(sql`
      WITH RECURSIVE subtree(id) AS (
        SELECT id FROM ${organisations} WHERE id = ${rootOrganisationId}
        UNION
        SELECT o.id FROM ${organisations} o JOIN subtree s ON o.parent_id = s.id
      )
      SELECT id FROM subtree
    `);
    return Array.from(rows).map((r) => r.id);
  }

  /**
   * Passed gradings for the federation reports: a pass, or a conditional pass
   * whose condition was fulfilled, at events of the organisations with
   * grading dates from–to, by date and name. Withdrawn enrolments never have
   * a result.
   */
  async reportRows(
    organisationIds: readonly string[],
    from: string,
    to: string,
  ): Promise<ReportRow[]> {
    if (organisationIds.length === 0) return [];
    return this.db
      .select({
        enrolmentId: gradingEnrolments.id,
        eventId: gradingEvents.id,
        taidokaName: gradingEnrolments.taidokaName,
        taidokaFirstName: gradingEnrolments.taidokaFirstName,
        taidokaLastName: gradingEnrolments.taidokaLastName,
        taidokaBirthDate: gradingEnrolments.taidokaBirthDate,
        taidokaSex: gradingEnrolments.taidokaSex,
        appliedGrade: gradingEnrolments.appliedGrade,
        resultGrade: gradingEnrolments.resultGrade,
        score: gradingEnrolments.score,
        clubName: gradingEnrolments.clubName,
        clubSbkId: reportClub.sbkId,
        location: gradingEvents.location,
        date: gradingEvents.date,
      })
      .from(gradingEnrolments)
      .innerJoin(gradingEvents, eq(gradingEvents.id, gradingEnrolments.eventId))
      .leftJoin(gradingConditions, eq(gradingConditions.enrolmentId, gradingEnrolments.id))
      .leftJoin(reportClub, eq(reportClub.id, gradingEnrolments.clubOrganisationId))
      .where(
        and(
          inArray(gradingEvents.organisationId, [...organisationIds]),
          gte(gradingEvents.date, from),
          lte(gradingEvents.date, to),
          isNull(gradingEnrolments.withdrawnAt),
          or(
            eq(gradingEnrolments.result, 'pass'),
            and(
              eq(gradingEnrolments.result, 'conditional_pass'),
              eq(gradingConditions.status, 'fulfilled'),
            ),
          ),
        ),
      )
      .orderBy(
        asc(gradingEvents.date),
        asc(gradingEnrolments.taidokaLastName),
        asc(gradingEnrolments.taidokaFirstName),
        asc(gradingEnrolments.taidokaName),
      );
  }

  /** Every enrolment of the user, withdrawn ones included, for their data export. */
  async exportRowsForUser(userId: string) {
    return this.db
      .select({
        enrolment: gradingEnrolments,
        event: {
          id: gradingEvents.id,
          date: gradingEvents.date,
          title: gradingEvents.title,
          location: gradingEvents.location,
        },
        organisation: {
          id: organisations.id,
          type: organisations.type,
          nameEn: organisations.nameEn,
          nameSv: organisations.nameSv,
          nameFi: organisations.nameFi,
        },
        rank: rankColumns,
        condition: gradingConditions,
      })
      .from(gradingEnrolments)
      .innerJoin(gradingEvents, eq(gradingEvents.id, gradingEnrolments.eventId))
      .innerJoin(organisations, eq(organisations.id, gradingEvents.organisationId))
      .innerJoin(beltRanks, eq(beltRanks.id, gradingEnrolments.rankId))
      .leftJoin(gradingConditions, eq(gradingConditions.enrolmentId, gradingEnrolments.id))
      .where(eq(gradingEnrolments.userId, userId))
      .orderBy(desc(gradingEvents.date), desc(gradingEnrolments.enrolledAt));
  }

  /**
   * Memberships (any role) in the organisation and every organisation below
   * it: the people within a grading event's scope.
   */
  async membersInSubtree(rootOrganisationId: string): Promise<MemberRow[]> {
    const rows = await this.db.execute<{
      user_id: string;
      name: string | null;
      email: string;
      organisation_id: string;
      organisation_type: OrganisationType;
      name_en: string;
      name_sv: string;
      name_fi: string;
    }>(sql`
      WITH RECURSIVE subtree(id) AS (
        SELECT id FROM ${organisations} WHERE id = ${rootOrganisationId}
        UNION
        SELECT o.id FROM ${organisations} o JOIN subtree s ON o.parent_id = s.id
      )
      SELECT DISTINCT m.user_id, u.name, u.email, m.organisation_id,
             o.type AS organisation_type, o.name_en, o.name_sv, o.name_fi
      FROM ${organisationMembership} m
      JOIN subtree s ON s.id = m.organisation_id
      JOIN ${organisations} o ON o.id = m.organisation_id
      JOIN ${user} u ON u.id = m.user_id
      WHERE u.deactivated_at IS NULL
    `);
    return Array.from(rows).map((r) => ({
      userId: r.user_id,
      name: r.name,
      email: r.email,
      organisation: {
        id: r.organisation_id,
        type: r.organisation_type,
        nameEn: r.name_en,
        nameSv: r.name_sv,
        nameFi: r.name_fi,
      },
    }));
  }
}
