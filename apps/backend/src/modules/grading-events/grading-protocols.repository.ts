import { Inject, Injectable } from '@nestjs/common';
import { type ChecklistForm } from '@repo/contracts/grading-checklists';
import { and, asc, count, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';

import {
  DRIZZLE,
  type DrizzleDb,
  type DrizzleExecutor,
} from '../../infrastructure/database/client.js';
import {
  type DbGradingProtocol,
  type DbGradingProtocolMark,
  gradingEnrolments,
  gradingProtocolMarks,
  gradingProtocols,
} from '../../infrastructure/database/schema/index.js';

/** A protocol with its marks. */
export interface ProtocolRow extends DbGradingProtocol {
  marks: DbGradingProtocolMark[];
}

/** The protocol columns an examiner changes. */
export type ProtocolPatch = Partial<
  Pick<
    DbGradingProtocol,
    | 'notes'
    | 'goodPoints'
    | 'badPoints'
    | 'generalComment'
    | 'writtenScore'
    | 'technicalScore'
    | 'lockedAt'
    | 'approvedAt'
  >
>;

/**
 * Grading protocols and their marks (plan 2026-12-10-grading-protocols §3.4).
 * The only file of the protocols feature that touches Drizzle.
 */
@Injectable()
export class GradingProtocolsRepository {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {}

  transaction<T>(fn: (tx: DrizzleExecutor) => Promise<T>): Promise<T> {
    return this.db.transaction(fn);
  }

  /** The enrolment's protocols with their marks, oldest first. */
  async listForEnrolment(
    enrolmentId: string,
    tx: DrizzleExecutor = this.db,
  ): Promise<ProtocolRow[]> {
    const rows = await tx
      .select()
      .from(gradingProtocols)
      .where(eq(gradingProtocols.enrolmentId, enrolmentId))
      .orderBy(asc(gradingProtocols.createdAt));
    return this.withMarks(rows, tx);
  }

  async findById(id: string, tx: DrizzleExecutor = this.db): Promise<ProtocolRow | null> {
    const rows = await tx.select().from(gradingProtocols).where(eq(gradingProtocols.id, id));
    const [row] = await this.withMarks(rows, tx);
    return row ?? null;
  }

  /**
   * The examiner's protocol of the enrolment, created when there is none.
   * Safe against two requests at once: the unique index decides.
   */
  async findOrCreate(
    tx: DrizzleExecutor,
    values: { enrolmentId: string; examinerUserId: string; examinerName: string; isHead: boolean },
  ): Promise<{ id: string; created: boolean }> {
    const [inserted] = await tx
      .insert(gradingProtocols)
      .values(values)
      .onConflictDoNothing()
      .returning({ id: gradingProtocols.id });
    if (inserted) return { id: inserted.id, created: true };
    const [row] = await tx
      .select({ id: gradingProtocols.id })
      .from(gradingProtocols)
      .where(
        and(
          eq(gradingProtocols.enrolmentId, values.enrolmentId),
          eq(gradingProtocols.examinerUserId, values.examinerUserId),
        ),
      );
    return { id: row!.id, created: false };
  }

  /** How many marks the enrolment's protocols have between them. */
  async markCountForEnrolment(enrolmentId: string, tx: DrizzleExecutor = this.db): Promise<number> {
    const [row] = await tx
      .select({ n: count() })
      .from(gradingProtocolMarks)
      .innerJoin(gradingProtocols, eq(gradingProtocols.id, gradingProtocolMarks.protocolId))
      .where(eq(gradingProtocols.enrolmentId, enrolmentId));
    return Number(row?.n ?? 0);
  }

  async setEnrolmentForm(
    tx: DrizzleExecutor,
    enrolmentId: string,
    form: ChecklistForm,
    version: string,
  ): Promise<void> {
    await tx
      .update(gradingEnrolments)
      .set({ protocolForm: form, protocolFormVersion: version })
      .where(eq(gradingEnrolments.id, enrolmentId));
  }

  async setMark(
    tx: DrizzleExecutor,
    protocolId: string,
    checkpointKey: string,
    points: number,
    copiedFromProtocolId: string | null = null,
  ): Promise<void> {
    await tx
      .insert(gradingProtocolMarks)
      .values({ protocolId, checkpointKey, points, copiedFromProtocolId })
      .onConflictDoUpdate({
        target: [gradingProtocolMarks.protocolId, gradingProtocolMarks.checkpointKey],
        set: { points, copiedFromProtocolId, markedAt: new Date() },
      });
  }

  /**
   * Approves one protocol as the basis for the result and locks every
   * protocol of its enrolment (plan 2026-12-10-grading-protocols §2
   * "Approval"). The partial unique index allows one approved protocol per
   * enrolment.
   */
  async approve(tx: DrizzleExecutor, enrolmentId: string, protocolId: string): Promise<void> {
    const now = new Date();
    await tx
      .update(gradingProtocols)
      .set({
        lockedAt: sql`coalesce(${gradingProtocols.lockedAt}, ${now.toISOString()}::timestamptz)`,
        updatedAt: now,
      })
      .where(eq(gradingProtocols.enrolmentId, enrolmentId));
    await tx
      .update(gradingProtocols)
      .set({ approvedAt: now })
      .where(eq(gradingProtocols.id, protocolId));
  }

  /**
   * The enrolments whose head examiner is `examinerUserId`, whose own
   * protocol is locked, and where no protocol is approved yet: the head
   * examiner's approvals to do (dashboard). Withdrawn enrolments and those
   * with a result already are left out.
   */
  async awaitingApprovalByHead(
    examinerUserId: string,
  ): Promise<{ enrolmentId: string; eventId: string }[]> {
    return this.db
      .select({ enrolmentId: gradingProtocols.enrolmentId, eventId: gradingEnrolments.eventId })
      .from(gradingProtocols)
      .innerJoin(gradingEnrolments, eq(gradingEnrolments.id, gradingProtocols.enrolmentId))
      .where(
        and(
          eq(gradingProtocols.examinerUserId, examinerUserId),
          eq(gradingProtocols.isHead, true),
          isNotNull(gradingProtocols.lockedAt),
          isNull(gradingEnrolments.withdrawnAt),
          isNull(gradingEnrolments.result),
          sql`not exists (select 1 from ${gradingProtocols} as approved where approved.enrolment_id = ${gradingProtocols.enrolmentId} and approved.approved_at is not null)`,
        ),
      );
  }

  /** The approved protocols of the enrolments, with their marks. */
  async approvedForEnrolments(
    enrolmentIds: readonly string[],
    tx: DrizzleExecutor = this.db,
  ): Promise<ProtocolRow[]> {
    if (enrolmentIds.length === 0) return [];
    const rows = await tx
      .select()
      .from(gradingProtocols)
      .where(
        and(
          inArray(gradingProtocols.enrolmentId, [...enrolmentIds]),
          isNotNull(gradingProtocols.approvedAt),
        ),
      );
    return this.withMarks(rows, tx);
  }

  async clearMark(tx: DrizzleExecutor, protocolId: string, checkpointKey: string): Promise<void> {
    await tx
      .delete(gradingProtocolMarks)
      .where(
        and(
          eq(gradingProtocolMarks.protocolId, protocolId),
          eq(gradingProtocolMarks.checkpointKey, checkpointKey),
        ),
      );
  }

  async update(tx: DrizzleExecutor, id: string, patch: ProtocolPatch): Promise<void> {
    await tx
      .update(gradingProtocols)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(gradingProtocols.id, id));
  }

  private async withMarks(rows: DbGradingProtocol[], tx: DrizzleExecutor): Promise<ProtocolRow[]> {
    if (rows.length === 0) return [];
    const marks = await tx
      .select()
      .from(gradingProtocolMarks)
      .where(
        inArray(
          gradingProtocolMarks.protocolId,
          rows.map((r) => r.id),
        ),
      )
      .orderBy(asc(gradingProtocolMarks.markedAt));
    return rows.map((r) => ({ ...r, marks: marks.filter((m) => m.protocolId === r.id) }));
  }
}
