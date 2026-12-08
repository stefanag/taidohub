import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, lt, sql } from 'drizzle-orm';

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
  gradingEnrolments,
  gradingEventExaminers,
  gradingEventRanks,
  gradingEvents,
  organisationMembership,
  organisations,
  user,
  userProfile,
} from '../../infrastructure/database/schema/index.js';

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
  /** The first club the taidoka is a member of, for display. */
  club: Names | null;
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
  taidokaName: string | null;
  taidokaBirthDate: string | null;
  clubOrganisationId: string | null;
  clubName: string | null;
  rankName: string | null;
  beltSystemName: string | null;
  examinerName: string | null;
}

/** What the result snapshot records about the taidoka and the rank. */
export interface SnapshotSource {
  name: string | null;
  birthDate: string | null;
  club: { id: string; nameEn: string } | null;
  rankName: string;
  beltSystemName: string;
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
    const club = sql<Names | null>`(
      SELECT json_build_object('nameEn', o.name_en, 'nameSv', o.name_sv, 'nameFi', o.name_fi)
      FROM ${organisationMembership} m
      JOIN ${organisations} o ON o.id = m.organisation_id
      WHERE m.user_id = ${gradingEnrolments.userId} AND o.type = 'club'
      ORDER BY o.name_en LIMIT 1
    )`;
    return tx
      .select({
        enrolment: gradingEnrolments,
        userName: user.name,
        userEmail: user.email,
        rank: rankColumns,
        club,
      })
      .from(gradingEnrolments)
      .leftJoin(user, eq(user.id, gradingEnrolments.userId))
      .innerJoin(beltRanks, eq(beltRanks.id, gradingEnrolments.rankId));
  }

  private static toEnrolmentRow(r: {
    enrolment: DbGradingEnrolment;
    userName: string | null;
    userEmail: string | null;
    rank: RankSummary;
    club: Names | null;
  }): EnrolmentRow {
    return {
      ...r.enrolment,
      userName: r.userName,
      userEmail: r.userEmail,
      rank: r.rank,
      club: r.club,
    };
  }

  async activeEnrolmentsForEvent(eventId: string): Promise<EnrolmentRow[]> {
    const rows = await this.enrolmentSelect(this.db)
      .where(and(eq(gradingEnrolments.eventId, eventId), isNull(gradingEnrolments.withdrawnAt)))
      .orderBy(asc(user.name), asc(user.email));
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

  /**
   * The taidoka's name, birth date and club (the first club they are a member
   * of, as the enrolment list shows it) and the rank's names, for the result
   * snapshot.
   */
  async snapshotSource(
    tx: DrizzleExecutor,
    userId: string | null,
    rankId: string,
  ): Promise<SnapshotSource> {
    const [rank] = await tx
      .select({ rankName: beltRanks.nameRomaji, beltSystemName: beltSystems.nameEn })
      .from(beltRanks)
      .innerJoin(beltSystems, eq(beltSystems.id, beltRanks.systemId))
      .where(eq(beltRanks.id, rankId))
      .limit(1);
    let person: { name: string | null; birthDate: string | null } = {
      name: null,
      birthDate: null,
    };
    let club: SnapshotSource['club'] = null;
    if (userId) {
      const [p] = await tx
        .select({ name: user.name, birthDate: userProfile.dateOfBirth })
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
    }
    return {
      ...person,
      club,
      rankName: rank?.rankName ?? '',
      beltSystemName: rank?.beltSystemName ?? '',
    };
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
