import { subject } from '@casl/ability';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ErrorCodes } from '@repo/contracts/errors';
import {
  checklistForm,
  CURRENT_CHECKLIST_VERSION,
  findCheckpoint,
  scoreChecklist,
  type ChecklistFormVersion,
} from '@repo/contracts/grading-checklists';
import {
  type GradingProtocol,
  type GradingProtocolsResponse,
  type ProtocolScore,
  type SetProtocolFormInput,
  type UpdateGradingProtocolInput,
} from '@repo/contracts/grading-protocols';

import { AbilityFactory } from '../../infrastructure/ability/ability.factory.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { type DrizzleExecutor } from '../../infrastructure/database/client.js';
import { AuditLogService } from '../audit-log/audit-log.service.js';

import {
  GradingEventsService,
  REPORT_DENIAL_MESSAGES,
  type ProtocolAccess,
} from './grading-events.service.js';
import {
  GradingProtocolsRepository,
  type ProtocolPatch,
  type ProtocolRow,
} from './grading-protocols.repository.js';

/**
 * Grading protocols (plan 2026-12-10-grading-protocols, phase 3: recording).
 * Each examiner of a grading records their own protocol of an enrolment on
 * the enrolment's checklist: marks, notes, good and bad points, a comment and
 * the written score. The technical score is recomputed on every mark.
 *
 * Authorization, in two layers as Hard Rule 2 asks: the controller's CASL
 * gate, then here `GradingEventsService.protocolAccess` (who may see and
 * record which enrolment's protocols, from the event's examiners and the
 * organisation tree) and a CASL check on the concrete protocol (only its
 * examiner changes it).
 */
@Injectable()
export class GradingProtocolsService {
  constructor(
    private readonly repo: GradingProtocolsRepository,
    private readonly events: GradingEventsService,
    private readonly abilities: AbilityFactory,
    private readonly audit: AuditLogService,
  ) {}

  /**
   * The caller's approvals to do as head examiner, for the dashboard: the
   * enrolments whose own protocol is locked and that have no approved
   * protocol yet. Only the caller's own protocols are read, so no further
   * check is needed.
   */
  async awaitingMyApproval(actor: AuthenticatedUser): Promise<{ enrolmentId: string; eventId: string }[]> {
    return this.repo.awaitingApprovalByHead(actor.id);
  }

  async list(actor: AuthenticatedUser, enrolmentId: string): Promise<GradingProtocolsResponse> {
    return this.response(actor, await this.events.protocolAccess(actor, enrolmentId));
  }

  /** Creates the caller's protocol of the enrolment, or returns it when it exists. */
  async create(actor: AuthenticatedUser, enrolmentId: string): Promise<GradingProtocolsResponse> {
    const access = await this.events.protocolAccess(actor, enrolmentId);
    this.assertMayRecord(access);
    await this.repo.transaction(async (tx) => {
      if (!access.enrolment.protocolForm) {
        // The first protocol fixes the enrolment's form: the rank's default.
        await this.repo.setEnrolmentForm(
          tx,
          enrolmentId,
          access.defaultForm,
          CURRENT_CHECKLIST_VERSION,
        );
      }
      const { id, created } = await this.repo.findOrCreate(tx, {
        enrolmentId,
        examinerUserId: actor.id,
        examinerName: actor.name ?? actor.email,
        isHead: access.isHead,
      });
      if (created) await this.record(tx, actor, id, 'create', null, { enrolmentId });
    });
    return this.list(actor, enrolmentId);
  }

  /** The head examiner chooses the enrolment's checklist, while no protocol has a mark. */
  async setForm(
    actor: AuthenticatedUser,
    enrolmentId: string,
    input: SetProtocolFormInput,
  ): Promise<GradingProtocolsResponse> {
    const access = await this.events.protocolAccess(actor, enrolmentId);
    this.assertMayRecord(access);
    if (!access.isHead) {
      throw new ForbiddenException({
        error: {
          code: ErrorCodes.NOT_HEAD_EXAMINER,
          message: 'Only the head examiner chooses the checklist.',
        },
      });
    }
    await this.repo.transaction(async (tx) => {
      if ((await this.repo.markCountForEnrolment(enrolmentId, tx)) > 0) {
        throw new ConflictException({
          error: {
            code: ErrorCodes.PROTOCOL_FORM_LOCKED,
            message: 'The checklist can no longer change: a protocol has marks.',
          },
        });
      }
      await this.repo.setEnrolmentForm(tx, enrolmentId, input.form, CURRENT_CHECKLIST_VERSION);
      await this.audit.record({
        tx,
        entityType: 'grading_enrolment',
        entityId: enrolmentId,
        action: 'update',
        userId: actor.id,
        impersonatedById: actor.impersonatedBy ?? null,
        actingUserId: null,
        before: { protocolForm: access.enrolment.protocolForm },
        after: { protocolForm: input.form },
      });
    });
    return this.list(actor, enrolmentId);
  }

  /** Marks a check point (1 point, or up to the section's max on a graded section). */
  async mark(
    actor: AuthenticatedUser,
    protocolId: string,
    checkpointKey: string,
    points: number,
    copiedFrom?: string,
  ): Promise<ProtocolScore> {
    const { row, form } = await this.editable(actor, protocolId);
    if (copiedFrom !== undefined) {
      // Only another protocol of the same enrolment can lend a mark.
      const source = await this.repo.findById(copiedFrom);
      if (!source || source.id === row.id || source.enrolmentId !== row.enrolmentId) {
        throw new BadRequestException({
          error: {
            code: ErrorCodes.VALIDATION_FAILED,
            message: 'A mark can only be taken over from another protocol of the same enrolment.',
            details: { field: 'copiedFrom' },
          },
        });
      }
    }
    const located = findCheckpoint(form, checkpointKey);
    if (!located) throw this.unknownKey(checkpointKey);
    const scoring = located.section.scoring;
    const value = scoring.kind === 'graded' ? Math.min(Math.max(1, points), scoring.max) : 1;
    return this.repo.transaction(async (tx) => {
      await this.repo.setMark(tx, row.id, checkpointKey, value, copiedFrom ?? null);
      return this.rescore(tx, row.id, form);
    });
  }

  async clearMark(
    actor: AuthenticatedUser,
    protocolId: string,
    checkpointKey: string,
  ): Promise<ProtocolScore> {
    const { row, form } = await this.editable(actor, protocolId);
    if (!findCheckpoint(form, checkpointKey)) throw this.unknownKey(checkpointKey);
    return this.repo.transaction(async (tx) => {
      await this.repo.clearMark(tx, row.id, checkpointKey);
      return this.rescore(tx, row.id, form);
    });
  }

  /** Notes (merged by key; an empty or null note removes it), points, comment, written score. */
  async update(
    actor: AuthenticatedUser,
    protocolId: string,
    input: UpdateGradingProtocolInput,
  ): Promise<GradingProtocol> {
    const { row, form } = await this.editable(actor, protocolId);
    let notes: Record<string, string> | undefined;
    if (input.notes) {
      const keys = new Set(form.sections.flatMap((s) => [s.key, ...s.items.map((i) => i.key)]));
      notes = { ...row.notes };
      for (const [key, value] of Object.entries(input.notes)) {
        if (!keys.has(key)) throw this.unknownKey(key);
        if (value) notes[key] = value;
        else delete notes[key];
      }
    }
    const patch: ProtocolPatch = {};
    if (notes) patch.notes = notes;
    if (input.goodPoints !== undefined) patch.goodPoints = input.goodPoints || null;
    if (input.badPoints !== undefined) patch.badPoints = input.badPoints || null;
    if (input.generalComment !== undefined) patch.generalComment = input.generalComment || null;
    if (input.writtenScore !== undefined) patch.writtenScore = input.writtenScore;
    await this.repo.transaction((tx) => this.repo.update(tx, row.id, patch));
    return this.one(actor, protocolId);
  }

  /** The examiner marks their protocol done; it no longer changes. */
  async lock(actor: AuthenticatedUser, protocolId: string): Promise<GradingProtocol> {
    const { row } = await this.editable(actor, protocolId);
    await this.repo.transaction(async (tx) => {
      await this.repo.update(tx, row.id, { lockedAt: new Date() });
      await this.record(tx, actor, row.id, 'update', null, {
        lockedAt: true,
        technicalScore: row.technicalScore,
        marks: row.marks.length,
      });
    });
    return this.one(actor, protocolId);
  }

  /**
   * The head examiner approves their protocol as the basis for the result
   * (plan §2 "Approval"). Every protocol of the enrolment is locked; only one
   * is ever approved. A protocol already marked done can still be approved.
   */
  async approve(actor: AuthenticatedUser, protocolId: string): Promise<GradingProtocolsResponse> {
    const row = await this.repo.findById(protocolId);
    if (!row) throw this.notFound();
    const access = await this.events.protocolAccess(actor, row.enrolmentId);
    this.assertOwn(actor, row);
    this.assertMayRecord(access);
    if (!access.isHead) {
      throw new ForbiddenException({
        error: {
          code: ErrorCodes.NOT_HEAD_EXAMINER,
          message: 'Only the head examiner approves a protocol.',
        },
      });
    }
    await this.repo.transaction(async (tx) => {
      const rows = await this.repo.listForEnrolment(row.enrolmentId, tx);
      if (rows.some((r) => r.approvedAt !== null)) {
        throw new ConflictException({
          error: {
            code: ErrorCodes.PROTOCOL_ALREADY_APPROVED,
            message: 'A protocol of this enrolment is already approved.',
          },
        });
      }
      await this.repo.approve(tx, row.enrolmentId, row.id);
      await this.record(tx, actor, row.id, 'update', null, {
        approvedAt: true,
        technicalScore: row.technicalScore,
        protocols: rows.length,
      });
    });
    return this.list(actor, row.enrolmentId);
  }

  // ---------- helpers ----------

  private async one(actor: AuthenticatedUser, protocolId: string): Promise<GradingProtocol> {
    const row = (await this.repo.findById(protocolId))!;
    const access = await this.events.protocolAccess(actor, row.enrolmentId);
    return this.toApi(actor, access, row, this.formOf(access));
  }

  private async response(
    actor: AuthenticatedUser,
    access: ProtocolAccess,
  ): Promise<GradingProtocolsResponse> {
    const form = this.formOf(access);
    const rows = await this.repo.listForEnrolment(access.enrolment.id);
    // The taidoka reads only the approved protocol (plan §9 Q9).
    const visible = access.canReadAll ? rows : rows.filter((r) => r.approvedAt !== null);
    visible.sort(
      (a, b) => Number(b.examinerUserId === actor.id) - Number(a.examinerUserId === actor.id),
    );
    const mayRecord = access.recordDenial === null;
    const approved = rows.find((r) => r.approvedAt !== null);
    return {
      enrolmentId: access.enrolment.id,
      eventId: access.event.id,
      date: access.event.date,
      userName: access.enrolment.userName,
      club: access.enrolment.club,
      heldRank: access.heldRank,
      rank: access.enrolment.rank,
      form: form.form,
      formVersion: form.version,
      canRecord: mayRecord,
      canChangeForm: mayRecord && access.isHead && rows.every((r) => r.marks.length === 0),
      isHead: access.isHead,
      canApprove:
        mayRecord &&
        access.isHead &&
        approved === undefined &&
        rows.some((r) => r.examinerUserId === actor.id),
      approvedProtocolId: approved?.id ?? null,
      protocols: visible.map((r) => this.toApi(actor, access, r, form)),
    };
  }

  private toApi(
    actor: AuthenticatedUser,
    access: ProtocolAccess,
    row: ProtocolRow,
    form: ChecklistFormVersion,
  ): GradingProtocol {
    const marks = row.marks.map((m) => ({
      checkpointKey: m.checkpointKey,
      points: m.points,
      copiedFromProtocolId: m.copiedFromProtocolId,
    }));
    return {
      id: row.id,
      enrolmentId: row.enrolmentId,
      examinerUserId: row.examinerUserId,
      examinerName: row.examinerName,
      isHead: row.isHead,
      marks,
      score: scoreChecklist(
        form,
        Object.fromEntries(marks.map((m) => [m.checkpointKey, m.points])),
      ),
      notes: row.notes,
      goodPoints: row.goodPoints,
      badPoints: row.badPoints,
      generalComment: row.generalComment,
      writtenScore: row.writtenScore,
      lockedAt: row.lockedAt?.toISOString() ?? null,
      approvedAt: row.approvedAt?.toISOString() ?? null,
      canEdit:
        row.examinerUserId === actor.id && row.lockedAt === null && access.recordDenial === null,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /** The enrolment's form at its version, or the rank's default when no protocol fixed it yet. */
  private formOf(access: ProtocolAccess): ChecklistFormVersion {
    const form = access.enrolment.protocolForm ?? access.defaultForm;
    const version = access.enrolment.protocolFormVersion ?? CURRENT_CHECKLIST_VERSION;
    return checklistForm(form, version) ?? checklistForm(form)!;
  }

  /** The caller's own, unlocked protocol, while they may record. */
  private async editable(
    actor: AuthenticatedUser,
    protocolId: string,
  ): Promise<{ row: ProtocolRow; form: ChecklistFormVersion }> {
    const row = await this.repo.findById(protocolId);
    if (!row) throw this.notFound();
    // A protocol of an enrolment the caller cannot see answers 404 too.
    const access = await this.events.protocolAccess(actor, row.enrolmentId);
    this.assertOwn(actor, row);
    this.assertMayRecord(access);
    if (row.lockedAt) {
      throw new ConflictException({
        error: { code: ErrorCodes.PROTOCOL_LOCKED, message: 'The protocol is marked done.' },
      });
    }
    return { row, form: this.formOf(access) };
  }

  private notFound(): NotFoundException {
    return new NotFoundException({
      error: { code: ErrorCodes.NOT_FOUND, message: 'Protocol not found.' },
    });
  }

  /** Only its examiner changes a protocol (the CASL rule on the concrete row). */
  private assertOwn(actor: AuthenticatedUser, row: ProtocolRow): void {
    const ability = this.abilities.createForUser(actor);
    if (
      ability.cannot('update', subject('GradingProtocol', { examinerUserId: row.examinerUserId }))
    ) {
      throw new ForbiddenException({
        error: { code: ErrorCodes.FORBIDDEN, message: 'Only its examiner changes a protocol.' },
      });
    }
  }

  private assertMayRecord(access: ProtocolAccess): void {
    const denial = access.recordDenial;
    if (!denial) return;
    const status =
      denial === 'RESULT_BEFORE_GRADING_DATE' || denial === 'GRADING_EVENT_CANCELLED'
        ? BadRequestException
        : ForbiddenException;
    throw new status({
      error: { code: ErrorCodes[denial], message: REPORT_DENIAL_MESSAGES[denial] },
    });
  }

  private async rescore(
    tx: DrizzleExecutor,
    protocolId: string,
    form: ChecklistFormVersion,
  ): Promise<ProtocolScore> {
    const row = (await this.repo.findById(protocolId, tx))!;
    const score = scoreChecklist(
      form,
      Object.fromEntries(row.marks.map((m) => [m.checkpointKey, m.points])),
    );
    await this.repo.update(tx, protocolId, { technicalScore: score.technical });
    return score;
  }

  private unknownKey(key: string): BadRequestException {
    return new BadRequestException({
      error: {
        code: ErrorCodes.UNKNOWN_CHECKPOINT,
        message: `“${key}” is not on this protocol’s checklist.`,
        params: { key },
      },
    });
  }

  private record(
    tx: DrizzleExecutor,
    actor: AuthenticatedUser,
    entityId: string,
    action: 'create' | 'update',
    before: unknown,
    after: unknown,
  ): Promise<void> {
    return this.audit.record({
      tx,
      entityType: 'grading_protocol',
      entityId,
      action,
      userId: actor.id,
      impersonatedById: actor.impersonatedBy ?? null,
      actingUserId: null,
      before,
      after,
    });
  }
}
