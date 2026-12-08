import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import {
  DRIZZLE,
  type DrizzleDb,
  type DrizzleExecutor,
} from '../../infrastructure/database/client.js';
import {
  beltRanks,
  type DbGradingExaminer,
  gradingExaminers,
  organisations,
  user,
} from '../../infrastructure/database/schema/index.js';

import { type OrganisationSummary, type RankSummary } from './grading-events.repository.js';

export interface AppointmentRow extends DbGradingExaminer {
  userName: string | null;
  userEmail: string;
  appointedByName: string | null;
  organisation: OrganisationSummary;
  maxRank: RankSummary;
}

const appointedBy = alias(user, 'appointed_by');

/** The only file touching Drizzle for the examiner register (grading_examiner). */
@Injectable()
export class GradingExaminersRepository {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {}

  private select(tx: DrizzleExecutor) {
    return tx
      .select({
        appointment: gradingExaminers,
        userName: user.name,
        userEmail: user.email,
        appointedByName: appointedBy.name,
        organisation: {
          id: organisations.id,
          type: organisations.type,
          nameEn: organisations.nameEn,
          nameSv: organisations.nameSv,
          nameFi: organisations.nameFi,
        },
        maxRank: {
          id: beltRanks.id,
          systemId: beltRanks.systemId,
          level: beltRanks.level,
          nameRomaji: beltRanks.nameRomaji,
          nameEn: beltRanks.nameEn,
          nameSv: beltRanks.nameSv,
          nameFi: beltRanks.nameFi,
        },
      })
      .from(gradingExaminers)
      .innerJoin(user, eq(user.id, gradingExaminers.userId))
      .innerJoin(organisations, eq(organisations.id, gradingExaminers.organisationId))
      .innerJoin(beltRanks, eq(beltRanks.id, gradingExaminers.maxRankId))
      .leftJoin(appointedBy, eq(appointedBy.id, gradingExaminers.appointedByUserId));
  }

  private static toRow(r: {
    appointment: DbGradingExaminer;
    userName: string | null;
    userEmail: string;
    appointedByName: string | null;
    organisation: OrganisationSummary;
    maxRank: RankSummary;
  }): AppointmentRow {
    return {
      ...r.appointment,
      userName: r.userName,
      userEmail: r.userEmail,
      appointedByName: r.appointedByName,
      organisation: r.organisation,
      maxRank: r.maxRank,
    };
  }

  /** Every active appointment, for checking which ones cover an event. */
  async listActive(): Promise<AppointmentRow[]> {
    const rows = await this.select(this.db)
      .where(isNull(gradingExaminers.revokedAt))
      .orderBy(asc(user.name), asc(user.email));
    return rows.map(GradingExaminersRepository.toRow);
  }

  async listActiveForOrganisation(organisationId: string): Promise<AppointmentRow[]> {
    const rows = await this.select(this.db)
      .where(
        and(
          eq(gradingExaminers.organisationId, organisationId),
          isNull(gradingExaminers.revokedAt),
        ),
      )
      .orderBy(asc(user.name), asc(user.email));
    return rows.map(GradingExaminersRepository.toRow);
  }

  async listActiveForUser(userId: string): Promise<AppointmentRow[]> {
    const rows = await this.select(this.db).where(
      and(eq(gradingExaminers.userId, userId), isNull(gradingExaminers.revokedAt)),
    );
    return rows.map(GradingExaminersRepository.toRow);
  }

  async findActive(id: string, tx: DrizzleExecutor = this.db): Promise<AppointmentRow | null> {
    const [row] = await this.select(tx)
      .where(and(eq(gradingExaminers.id, id), isNull(gradingExaminers.revokedAt)))
      .limit(1);
    return row ? GradingExaminersRepository.toRow(row) : null;
  }

  /** Revokes the user's active appointment in the federation, if any, and returns it. */
  async revokeActiveFor(
    tx: DrizzleExecutor,
    organisationId: string,
    userId: string,
    byUserId: string,
  ): Promise<DbGradingExaminer | null> {
    const [row] = await tx
      .update(gradingExaminers)
      .set({ revokedAt: new Date(), revokedByUserId: byUserId })
      .where(
        and(
          eq(gradingExaminers.organisationId, organisationId),
          eq(gradingExaminers.userId, userId),
          isNull(gradingExaminers.revokedAt),
        ),
      )
      .returning();
    return row ?? null;
  }

  async revoke(tx: DrizzleExecutor, id: string, byUserId: string): Promise<void> {
    await tx
      .update(gradingExaminers)
      .set({ revokedAt: new Date(), revokedByUserId: byUserId })
      .where(and(eq(gradingExaminers.id, id), isNull(gradingExaminers.revokedAt)));
  }

  async insert(
    tx: DrizzleExecutor,
    values: {
      organisationId: string;
      userId: string;
      maxRankId: string;
      appointedByUserId: string;
    },
  ): Promise<string> {
    const [row] = await tx
      .insert(gradingExaminers)
      .values(values)
      .returning({ id: gradingExaminers.id });
    return row!.id;
  }
}
