import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ErrorCodes } from '@repo/contracts/errors';
import {
  type ChecklistForm,
  CURRENT_CHECKLIST_VERSION,
  DEFAULT_CHECKLIST_FORM,
} from '@repo/contracts/grading-checklists';
import {
  type CreateGradingEnrolmentInput,
  type GradingEnrolment,
  type GradingEnrolmentCandidate,
  type GradingEvent,
  type GradingEventDetail,
  type GradingEventOrganiserOption,
  type GradingEventRank,
  type ListGradingEventsQuery,
  type GradingCondition,
  type GradingConditionListItem,
  type GradingResultExport,
  type GradingEventExaminerCandidate,
  type ListGradingConditionsQuery,
  type NextGradingEventResponse,
  type ReportGradingResultInput,
  type ResolveGradingConditionInput,
  type SaveGradingEventInput,
  type SetGradingEventExaminersInput,
} from '@repo/contracts/grading-events';

import { AbilityFactory } from '../../infrastructure/ability/ability.factory.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { type DrizzleExecutor } from '../../infrastructure/database/client.js';
import { AuditLogService } from '../audit-log/audit-log.service.js';
import { BeltRanksService } from '../belt-catalog/belt-ranks.service.js';
import { BeltSystemsService } from '../belt-catalog/belt-systems.service.js';
import { MembershipsService } from '../memberships/memberships.service.js';
import { OrganisationsService } from '../organisations/organisations.service.js';
import { RankHistoryService } from '../rank-history/rank-history.service.js';

import {
  type ConditionRow,
  type EnrolmentRow,
  type EventRankRow,
  type EventRow,
  GradingEventsRepository,
  type Names,
} from './grading-events.repository.js';
import { GradingProtocolsRepository, type ProtocolRow } from './grading-protocols.repository.js';
import {
  enrolmentOpen,
  heldOrBelow,
  isManagerRole,
  type LadderRank,
  ladderFor,
  reportDenial,
  type ReportDenial,
  resolveDenial,
  suggestNextRank,
  todayIso,
  twoStepRankId,
  type TwoStepRank,
} from './grading-events.rules.js';
import { GradingExaminersService } from './grading-examiners.service.js';
import { GradingGuestMailer } from './grading-guest.mailer.js';
import { GradingGuestRepository } from './grading-guest.repository.js';
import { toEventRank } from './grading-mapping.js';

/**
 * Grading events (docs/superpowers/plans/2026-12-08-grading-events.md,
 * phases 1 and 2): events with the ranks that can be graded to, their
 * visibility, enrolment by the taidoka or by an instructor or admin, the
 * event's examiners, and the results they report. A pass is registered on the
 * taidoka at once as a verified grading, with the examiner as verifier; a fail
 * is kept only on the enrolment (§9 D6). A conditional pass carries a
 * condition with a deadline; resolving it fulfilled registers the rank.
 *
 * The scope of an event is its organisation and everything below it: a club
 * event is for the club's members, a national one for the members of the
 * federation's clubs, an international one for everybody under it. Published
 * federation events are visible to every signed-in user; a club's events to
 * the people in its scope and the instructors and admins of the
 * organisations above it. Organisers (orgadmins and instructors of the
 * organising organisation, and sysadmins) manage an event and see its drafts.
 *
 * The controller's CASL gate checks the action; the rules that need the
 * organisation tree (scope, visibility, who may enrol whom) are checked here
 * on the concrete event, as Hard Rule 2 asks.
 */
@Injectable()
export class GradingEventsService {
  constructor(
    private readonly repo: GradingEventsRepository,
    private readonly organisations: OrganisationsService,
    private readonly memberships: MembershipsService,
    private readonly ranks: BeltRanksService,
    private readonly beltSystems: BeltSystemsService,
    private readonly protocols: GradingProtocolsRepository,
    private readonly rankHistory: RankHistoryService,
    private readonly abilities: AbilityFactory,
    private readonly audit: AuditLogService,
    private readonly examiners: GradingExaminersService,
    private readonly guests: GradingGuestRepository,
    private readonly guestMailer: GradingGuestMailer,
  ) {}

  // ---------- reads ----------

  async list(actor: AuthenticatedUser, query: ListGradingEventsQuery): Promise<GradingEvent[]> {
    const ctx = this.context(actor);
    const rows = await this.repo.listEvents(query.when, todayIso());
    const visible = await this.filterVisible(ctx, rows);
    return this.toApiList(ctx, visible);
  }

  async next(actor: AuthenticatedUser): Promise<NextGradingEventResponse> {
    const ctx = this.context(actor);
    const rows = await this.repo.listEvents('upcoming', todayIso());
    const published = rows.filter((r) => r.status === 'published');
    const visible = await this.filterVisible(ctx, published);
    const [first] = await this.toApiList(ctx, visible.slice(0, 1));
    return { event: first ?? null };
  }

  async findOne(actor: AuthenticatedUser, id: string): Promise<GradingEventDetail> {
    const ctx = this.context(actor);
    const row = await this.loadVisible(ctx, id);
    const [event] = await this.toApiList(ctx, [row]);
    const canManage = this.canManage(ctx, row);
    const isExaminer = (await this.examinedEvents(ctx)).has(id);
    const all = await this.repo.activeEnrolmentsForEvent(id);
    const conditions = await this.repo.conditionsForEnrolments(all.map((e) => e.id));
    const gradingThresholds = await this.organisations.gradingThresholdsFor(row.organisationId);
    const twoStep = await this.twoStepRanks();
    const approved = new Map(
      (await this.protocols.approvedForEnrolments(all.map((e) => e.id))).map((p) => [
        p.enrolmentId,
        { id: p.id, technicalScore: p.technicalScore, writtenScore: p.writtenScore },
      ]),
    );
    const enrolments: GradingEnrolment[] = [];
    for (const e of all) {
      if (
        canManage ||
        isExaminer ||
        e.userId === actor.id ||
        (e.userId && (await this.canEnrolUser(ctx, row, e.userId)))
      ) {
        const enrolment = await this.toApiEnrolment(ctx, row, e, conditions.get(e.id) ?? null);
        enrolments.push({
          ...enrolment,
          twoStepRank: await twoStep(row, e),
          approvedProtocol: approved.get(e.id) ?? null,
        });
      }
    }
    const examiners = (await this.repo.examinersForEvents([id])).map((x) => ({
      userId: x.userId,
      name: x.name,
      isHead: x.isHead,
    }));
    const pending =
      canManage || isExaminer ? ((await this.guests.countPending([id])).get(id) ?? 0) : null;
    return {
      ...event!,
      enrolments,
      examiners,
      isExaminer,
      gradingThresholds,
      guestLinkToken: canManage ? row.guestLinkToken : null,
      pendingGuestApplications: pending,
    };
  }

  /** Appointed examiners whose appointment covers the event, for its organisers to choose from. */
  async examinerCandidates(
    actor: AuthenticatedUser,
    eventId: string,
  ): Promise<GradingEventExaminerCandidate[]> {
    const ctx = this.context(actor);
    const event = await this.loadManaged(ctx, eventId);
    const rows = await this.examiners.coveringByExaminer(
      await this.ancestors(ctx, event.organisationId),
    );
    return rows
      .map((r) => ({
        userId: r.userId,
        name: r.userName ?? r.userEmail,
        maxRank: toEventRank(r.maxRank),
        federation: r.organisation,
      }))
      .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''));
  }

  /** The organisations the caller may create events for, with their ladders. */
  async organiserOptions(actor: AuthenticatedUser): Promise<GradingEventOrganiserOption[]> {
    const ctx = this.context(actor);
    const ids =
      actor.role === 'sysadmin'
        ? null
        : [
            ...new Set(
              actor.memberships.filter((m) => isManagerRole(m.role)).map((m) => m.organisationId),
            ),
          ];
    const orgs = await this.organisations.listAll();
    const allRanks = await this.ranks.list();
    const options: GradingEventOrganiserOption[] = [];
    for (const org of orgs) {
      if (ids !== null && !ids.includes(org.id)) continue;
      const ladder = ladderFor(allRanks, await this.ancestors(ctx, org.id));
      options.push({
        id: org.id,
        type: org.type,
        nameEn: org.nameEn,
        nameSv: org.nameSv,
        nameFi: org.nameFi,
        ranks: ladder.map(toEventRank),
      });
    }
    return options;
  }

  /** The taidokas the caller may enrol in the event. */
  async candidates(
    actor: AuthenticatedUser,
    eventId: string,
  ): Promise<GradingEnrolmentCandidate[]> {
    const ctx = this.context(actor);
    const event = await this.loadVisible(ctx, eventId);
    const members = await this.repo.membersInSubtree(event.organisationId);
    const enrolled = new Set(
      (await this.repo.activeEnrolmentsForEvent(eventId)).map((e) => e.userId).filter(Boolean),
    );
    const ranks = (await this.repo.ranksForEvents([eventId])).map(toEventRank);
    const allRanks = await this.ranks.list();
    const byUser = new Map<string, GradingEnrolmentCandidate>();
    for (const m of members) {
      if (m.userId === actor.id) continue;
      if (!(await this.mayEnrolMember(ctx, event, m.organisation.id))) continue;
      const club = m.organisation.type === 'club' ? names(m.organisation) : null;
      const existing = byUser.get(m.userId);
      if (existing) {
        existing.club ??= club;
        continue;
      }
      byUser.set(m.userId, {
        userId: m.userId,
        name: m.name,
        email: m.email,
        club,
        suggestedRankId: suggestNextRank(
          allRanks,
          await this.rankHistory.latestPassedRankId(m.userId),
          ranks,
        ),
        heldRankIds: heldOf(allRanks, await this.rankHistory.passedRankIds(m.userId), ranks),
        enrolled: enrolled.has(m.userId),
      });
    }
    return [...byUser.values()].sort((a, b) =>
      (a.name ?? a.email).localeCompare(b.name ?? b.email),
    );
  }

  // ---------- writes: events ----------

  async create(
    actor: AuthenticatedUser,
    input: SaveGradingEventInput,
  ): Promise<GradingEventDetail> {
    const ctx = this.context(actor);
    this.assertCanManageOrganisation(ctx, input.organisationId);
    await this.assertRanksInLadder(ctx, input.organisationId, input.rankIds);
    const id = await this.repo.transaction(async (tx) => {
      const row = await this.repo.insertEvent(tx, {
        ...eventColumns(input),
        organisationId: input.organisationId,
        createdByUserId: actor.id,
      });
      await this.repo.replaceRanks(tx, row.id, input.rankIds);
      await this.record(tx, actor, 'grading_event', row.id, 'create', null, input);
      return row.id;
    });
    return this.findOne(actor, id);
  }

  async update(
    actor: AuthenticatedUser,
    id: string,
    input: SaveGradingEventInput,
  ): Promise<GradingEventDetail> {
    const ctx = this.context(actor);
    const event = await this.loadManaged(ctx, id);
    if (input.organisationId !== event.organisationId) {
      this.assertCanManageOrganisation(ctx, input.organisationId);
      if ((await this.repo.countAllEnrolments(id)) > 0) {
        throw new ConflictException({
          error: {
            code: ErrorCodes.GRADING_EVENT_HAS_ENROLMENTS,
            message: 'The organiser of an event with enrolments cannot change.',
          },
        });
      }
    }
    await this.assertRanksInLadder(ctx, input.organisationId, input.rankIds);
    if (
      (input.status === 'cancelled' || input.date !== event.date) &&
      (await this.repo.countResults(id)) > 0
    ) {
      throw new ConflictException({
        error: {
          code: ErrorCodes.GRADING_EVENT_HAS_RESULTS,
          message: 'A grading with reported results can neither be cancelled nor moved.',
        },
      });
    }
    const active = await this.repo.activeEnrolmentsForEvent(id);
    const kept = new Set(input.rankIds);
    if (active.some((e) => !kept.has(e.rankId))) {
      throw new ConflictException({
        error: {
          code: ErrorCodes.GRADING_EVENT_HAS_ENROLMENTS,
          message: 'A rank that taidokas are enrolled to cannot be removed.',
        },
      });
    }
    if (input.status === 'draft' && event.status !== 'draft' && active.length > 0) {
      throw new ConflictException({
        error: {
          code: ErrorCodes.GRADING_EVENT_HAS_ENROLMENTS,
          message: 'An event with enrolments cannot go back to draft.',
        },
      });
    }
    await this.repo.transaction(async (tx) => {
      await this.repo.updateEvent(tx, id, {
        ...eventColumns(input),
        organisationId: input.organisationId,
      });
      await this.repo.replaceRanks(tx, id, input.rankIds);
      await this.record(tx, actor, 'grading_event', id, 'update', event, input);
    });
    return this.findOne(actor, id);
  }

  async delete(actor: AuthenticatedUser, id: string): Promise<void> {
    const ctx = this.context(actor);
    const event = await this.loadManaged(ctx, id);
    if ((await this.repo.countAllEnrolments(id)) > 0) {
      throw new ConflictException({
        error: {
          code: ErrorCodes.GRADING_EVENT_HAS_ENROLMENTS,
          message: 'An event that someone has enrolled in is kept; cancel it instead.',
        },
      });
    }
    await this.repo.transaction(async (tx) => {
      await this.repo.deleteEvent(tx, id);
      await this.record(tx, actor, 'grading_event', id, 'delete', event, null);
    });
  }

  // ---------- writes: enrolments ----------

  async enrol(
    actor: AuthenticatedUser,
    eventId: string,
    input: CreateGradingEnrolmentInput,
  ): Promise<GradingEventDetail> {
    const ctx = this.context(actor);
    const event = await this.loadVisible(ctx, eventId);
    const targetId = input.userId ?? actor.id;

    if (!enrolmentOpen(event, todayIso())) {
      throw new BadRequestException({
        error: {
          code: ErrorCodes.ENROLMENT_CLOSED,
          message: 'Enrolment for this grading is closed.',
        },
      });
    }
    if (targetId === actor.id) {
      if (!(await this.inScope(ctx, event, await this.memberOrganisationIds(ctx, actor.id)))) {
        throw new ForbiddenException({
          error: {
            code: ErrorCodes.NOT_IN_GRADING_SCOPE,
            message: 'This grading is for the members of the organiser and the clubs under it.',
          },
        });
      }
    } else if (!(await this.canEnrolUser(ctx, event, targetId))) {
      throw new ForbiddenException({
        error: {
          code: ErrorCodes.NOT_IN_GRADING_SCOPE,
          message:
            'You may only enrol taidokas you instruct or administer, within the grading’s scope.',
        },
      });
    }
    const offered = await this.repo.ranksForEvents([eventId]);
    if (!offered.some((r) => r.id === input.rankId)) {
      throw new BadRequestException({
        error: {
          code: ErrorCodes.RANK_NOT_OFFERED,
          message: 'That rank is not graded at this event.',
        },
      });
    }
    const held = await this.rankHistory.passedRankIds(targetId);
    if (heldOrBelow(await this.ranks.list(), input.rankId, held)) {
      throw new ConflictException({
        error: {
          code: ErrorCodes.RANK_ALREADY_HELD,
          message: 'The taidoka already holds that rank or a higher one.',
        },
      });
    }
    const [already] = await this.repo.activeEnrolmentsForUser(targetId, [eventId]);
    if (already) {
      throw new ConflictException({
        error: { code: ErrorCodes.ALREADY_ENROLLED, message: 'Already enrolled in this grading.' },
      });
    }
    await this.repo.transaction(async (tx) => {
      const id = await this.repo.insertEnrolment(tx, {
        eventId,
        userId: targetId,
        rankId: input.rankId,
        enrolledByUserId: actor.id,
      });
      await this.record(tx, actor, 'grading_enrolment', id, 'create', null, {
        eventId,
        userId: targetId,
        rankId: input.rankId,
      });
    });
    return this.findOne(actor, eventId);
  }

  async withdraw(actor: AuthenticatedUser, eventId: string, enrolmentId: string): Promise<void> {
    const ctx = this.context(actor);
    const event = await this.loadVisible(ctx, eventId);
    const enrolment = await this.repo.findEnrolment(enrolmentId);
    if (!enrolment || enrolment.eventId !== eventId || enrolment.withdrawnAt) {
      throw new NotFoundException({
        error: { code: ErrorCodes.NOT_FOUND, message: 'Enrolment not found.' },
      });
    }
    if (enrolment.result !== null) {
      throw new ConflictException({
        error: {
          code: ErrorCodes.ENROLMENT_HAS_RESULT,
          message: 'An enrolment with a reported result is kept.',
        },
      });
    }
    if (!(await this.canWithdraw(ctx, event, enrolment))) {
      throw new ForbiddenException({
        error: { code: ErrorCodes.FORBIDDEN, message: 'You may not withdraw this enrolment.' },
      });
    }
    if (event.date < todayIso()) {
      throw new BadRequestException({
        error: {
          code: ErrorCodes.GRADING_EVENT_STARTED,
          message: 'The grading has taken place; its enrolments are kept.',
        },
      });
    }
    await this.repo.transaction(async (tx) => {
      await this.repo.withdrawEnrolment(tx, enrolmentId, actor.id);
      await this.record(tx, actor, 'grading_enrolment', enrolmentId, 'delete', enrolment, null);
    });
  }

  // ---------- writes: examiners and results ----------

  /** Replaces the event's examiners; each must hold an appointment covering the event. */
  async setExaminers(
    actor: AuthenticatedUser,
    eventId: string,
    input: SetGradingEventExaminersInput,
  ): Promise<GradingEventDetail> {
    const ctx = this.context(actor);
    const event = await this.loadManaged(ctx, eventId);
    const covering = new Set(
      (
        await this.examiners.coveringByExaminer(await this.ancestors(ctx, event.organisationId))
      ).map((r) => r.userId),
    );
    if (!input.examiners.every((e) => covering.has(e.userId))) {
      throw new BadRequestException({
        error: {
          code: ErrorCodes.EXAMINER_NOT_APPOINTED,
          message:
            'Every examiner must be appointed by the organiser or a federation above it, or internationally.',
        },
      });
    }
    const before = await this.repo.examinersForEvents([eventId]);
    await this.repo.transaction(async (tx) => {
      await this.repo.replaceExaminers(tx, eventId, input.examiners);
      await this.record(
        tx,
        actor,
        'grading_event',
        eventId,
        'update',
        { examiners: before },
        input,
      );
    });
    return this.findOne(actor, eventId);
  }

  /**
   * Reports or corrects an enrolment's result (plan §4 "Results"). A pass
   * registers the rank on the taidoka as a verified grading on the grading
   * date, with the examiner as verifier; correcting a pass removes that
   * grading. The result, with a snapshot of the taidoka, club, rank and
   * examiner, stays on the enrolment for the federation reports.
   */
  async reportResult(
    actor: AuthenticatedUser,
    enrolmentId: string,
    input: ReportGradingResultInput,
  ): Promise<GradingEventDetail> {
    const ctx = this.context(actor);
    const enrolment = await this.repo.findEnrolment(enrolmentId);
    if (!enrolment || enrolment.withdrawnAt) {
      throw new NotFoundException({
        error: { code: ErrorCodes.NOT_FOUND, message: 'Enrolment not found.' },
      });
    }
    const event = await this.loadVisible(ctx, enrolment.eventId);
    const denial = await this.reportDenialFor(ctx, event, enrolment);
    if (denial) {
      const status =
        denial === 'RESULT_BEFORE_GRADING_DATE' || denial === 'GRADING_EVENT_CANCELLED'
          ? BadRequestException
          : denial === 'RESULT_ALREADY_REPORTED'
            ? ConflictException
            : ForbiddenException;
      throw new status({
        error: { code: ErrorCodes[denial], message: REPORT_DENIAL_MESSAGES[denial] },
      });
    }
    const condition = (await this.repo.conditionsForEnrolments([enrolmentId])).get(enrolmentId);
    if (condition && condition.status !== 'active') {
      throw new ConflictException({
        error: {
          code: ErrorCodes.CONDITION_RESOLVED,
          message: 'The condition of this result is resolved; the result is final.',
        },
      });
    }
    const newCondition = input.result === 'conditional_pass' ? input.condition! : null;
    if (newCondition && newCondition.deadline < event.date) {
      throw new BadRequestException({
        error: {
          code: ErrorCodes.CONDITION_DEADLINE_BEFORE_GRADING,
          message: 'The deadline of a condition is on or after the grading date.',
        },
      });
    }
    const score = input.score ?? null;
    const twoStepRankId = input.twoSteps ? await this.twoStepTarget(event, enrolment, score) : null;
    if (
      enrolment.result === input.result &&
      enrolment.score === score &&
      enrolment.twoStepRankId === twoStepRankId &&
      !newCondition
    ) {
      return this.findOne(actor, event.id);
    }
    // The grade held before the grading, for the federation reports.
    const appliedRankId = enrolment.userId
      ? await this.rankHistory.passedRankBefore(enrolment.userId, event.date, event.id)
      : enrolment.guestHeldRankId;

    await this.repo.transaction(async (tx) => {
      if (enrolment.rankHistoryId) {
        await this.rankHistory.removeEventGrading(enrolment.rankHistoryId, tx);
      }
      if (enrolment.twoStepRankHistoryId) {
        await this.rankHistory.removeEventGrading(enrolment.twoStepRankHistoryId, tx);
      }
      if (condition) await this.repo.deleteActiveCondition(tx, enrolmentId);
      if (newCondition) {
        // The reporting examiner follows the condition up (§9 D7).
        await this.repo.insertCondition(tx, {
          enrolmentId,
          description: newCondition.description,
          deadline: newCondition.deadline,
          responsibleExaminerId: actor.id,
        });
      }
      const snap = await this.repo.snapshotSource(
        tx,
        enrolment.userId,
        enrolment.rankId,
        appliedRankId,
        twoStepRankId ?? enrolment.rankId,
        enrolment.userId ? null : enrolment.guestApplicationId,
      );
      const examinerName = actor.name;
      const organisationName = event.organisation.nameEn;
      const rankHistoryId =
        input.result === 'pass' && enrolment.userId
          ? await this.rankHistory.recordEventPass(
              {
                userId: enrolment.userId,
                rankId: enrolment.rankId,
                date: event.date,
                eventId: event.id,
                examinerUserId: actor.id,
                examinerName,
                organisationName,
              },
              tx,
            )
          : null;
      // A two-step pass registers the next rank too, on the same day.
      const twoStepRankHistoryId =
        twoStepRankId && enrolment.userId
          ? await this.rankHistory.recordEventPass(
              {
                userId: enrolment.userId,
                rankId: twoStepRankId,
                date: event.date,
                eventId: event.id,
                examinerUserId: actor.id,
                examinerName,
                organisationName,
              },
              tx,
            )
          : null;
      await this.repo.setResult(tx, enrolmentId, {
        result: input.result,
        resultByUserId: actor.id,
        resultAt: new Date(),
        rankHistoryId,
        twoStepRankId,
        twoStepRankHistoryId,
        protocolId: (await this.protocols.approvedForEnrolments([enrolmentId], tx))[0]?.id ?? null,
        taidokaName: snap.name,
        taidokaFirstName: snap.firstName,
        taidokaLastName: snap.lastName,
        taidokaBirthDate: snap.birthDate,
        taidokaSex: snap.sex,
        clubOrganisationId: snap.club?.id ?? null,
        clubName: snap.club?.nameEn ?? null,
        rankName: snap.rankName,
        beltSystemName: snap.beltSystemName,
        examinerName,
        appliedGrade: snap.appliedGrade,
        resultGrade: snap.resultGrade,
        score,
      });
      await this.record(
        tx,
        actor,
        'grading_enrolment',
        enrolmentId,
        'update',
        {
          result: enrolment.result,
          resultByUserId: enrolment.resultByUserId,
          twoStepRankId: enrolment.twoStepRankId,
          condition,
        },
        { result: input.result, score, rankHistoryId, twoStepRankId, condition: newCondition },
      );
    });
    // Decision 6: a guest is mailed when they pass (a correction to a pass too).
    if (enrolment.guestApplicationId && input.result === 'pass') {
      await this.guestMailer.sendResult(enrolmentId);
    }
    return this.findOne(actor, event.id);
  }

  /**
   * Resolves a conditional pass's condition (plan §4 "Conditions"). Fulfilled
   * registers the rank as a pass does: dated the grading day (§9 D5), with
   * the resolving examiner as verifier. Not fulfilled leaves the grading
   * failed; the result stays a conditional pass with its outcome, for the
   * federation reports.
   */
  async resolveCondition(
    actor: AuthenticatedUser,
    conditionId: string,
    input: ResolveGradingConditionInput,
  ): Promise<GradingEventDetail> {
    const ctx = this.context(actor);
    const condition = await this.repo.findCondition(conditionId);
    const enrolment = condition ? await this.repo.findEnrolment(condition.enrolmentId) : null;
    if (!condition || !enrolment) {
      throw new NotFoundException({
        error: { code: ErrorCodes.NOT_FOUND, message: 'Condition not found.' },
      });
    }
    const event = await this.loadVisible(ctx, enrolment.eventId);
    const denial = await this.resolveDenialFor(ctx, event, enrolment, condition);
    if (denial) {
      const status = denial === 'CONDITION_RESOLVED' ? ConflictException : ForbiddenException;
      throw new status({
        error: {
          code: ErrorCodes[denial],
          message:
            denial === 'CONDITION_RESOLVED'
              ? 'The condition is already resolved.'
              : REPORT_DENIAL_MESSAGES[denial],
        },
      });
    }
    await this.repo.transaction(async (tx) => {
      if (input.outcome === 'fulfilled' && enrolment.userId) {
        const rankHistoryId = await this.rankHistory.recordEventPass(
          {
            userId: enrolment.userId,
            rankId: enrolment.rankId,
            date: event.date,
            eventId: event.id,
            examinerUserId: actor.id,
            examinerName: actor.name,
            organisationName: event.organisation.nameEn,
          },
          tx,
        );
        await this.repo.setRankHistory(tx, enrolment.id, rankHistoryId);
      }
      await this.repo.resolveCondition(tx, conditionId, {
        status: input.outcome,
        resolvedByUserId: actor.id,
        note: input.note ?? null,
      });
      await this.record(tx, actor, 'grading_condition', conditionId, 'update', condition, input);
    });
    // Decision 6: a guest is mailed when their condition is fulfilled.
    if (enrolment.guestApplicationId && input.outcome === 'fulfilled') {
      await this.guestMailer.sendResult(enrolment.id);
    }
    return this.findOne(actor, event.id);
  }

  /**
   * What the caller may do with an enrolment's grading protocols (plan
   * 2026-12-10-grading-protocols §2 "Who sees what"), for the protocols
   * service. Examiners of the event and its organisers see every protocol;
   * the taidoka only theirs; anyone else gets a 404. Recording follows the
   * result rules (the grading is not cancelled and has begun, the caller
   * examines at it, is not the taidoka and their appointment reaches the
   * rank), except that another examiner's result does not stop it.
   */
  async protocolAccess(actor: AuthenticatedUser, enrolmentId: string): Promise<ProtocolAccess> {
    const ctx = this.context(actor);
    const enrolment = await this.repo.findEnrolment(enrolmentId);
    const event =
      enrolment && !enrolment.withdrawnAt ? await this.repo.findEvent(enrolment.eventId) : null;
    const isExaminer = event ? (await this.examinedEvents(ctx)).has(event.id) : false;
    const isSysadmin = actor.role === 'sysadmin';
    const isTaidoka = enrolment?.userId === actor.id;
    const canManage = event ? this.canManage(ctx, event) : false;
    if (!enrolment || !event || !(isExaminer || isSysadmin || isTaidoka || canManage)) {
      throw new NotFoundException({
        error: { code: ErrorCodes.NOT_FOUND, message: 'Enrolment not found.' },
      });
    }
    const recordDenial = await this.reportDenialFor(ctx, event, {
      ...enrolment,
      result: null,
      resultByUserId: null,
    });
    const examiners = await this.repo.examinersForEvents([event.id]);
    const head = examiners.find((x) => x.isHead);
    const ranks = await this.ranks.list();
    const rankRow = ranks.find((r) => r.id === enrolment.rankId);
    const heldId = enrolment.userId
      ? await this.rankHistory.passedRankBefore(enrolment.userId, event.date, event.id)
      : enrolment.guestHeldRankId;
    const held = heldId ? ranks.find((r) => r.id === heldId) : undefined;
    return {
      event: { id: event.id, date: event.date, organisationId: event.organisationId },
      enrolment: {
        id: enrolment.id,
        userId: enrolment.userId,
        userName: enrolment.userName ?? enrolment.userEmail,
        club: enrolment.club,
        rank: toEventRank(enrolment.rank),
        protocolForm: enrolment.protocolForm,
        protocolFormVersion: enrolment.protocolFormVersion,
      },
      heldRank: held ? toEventRank(held) : null,
      defaultForm: rankRow?.defaultProtocolForm ?? DEFAULT_CHECKLIST_FORM,
      recordDenial,
      isExaminer,
      isHead: isExaminer && (head ? head.userId === actor.id : true),
      canReadAll: isExaminer || isSysadmin || canManage,
      isSysadmin,
    };
  }

  /**
   * The user's own enrolments, withdrawn ones included, with their results,
   * conditions and what was recorded about them, for their data export. Not
   * gated by the feature flag: it is data held about them either way.
   */
  async exportOwn(actor: AuthenticatedUser): Promise<GradingResultExport[]> {
    const rows = await this.repo.exportRowsForUser(actor.id);
    const protocols = new Map(
      (await this.protocols.approvedForEnrolments(rows.map((r) => r.enrolment.id))).map((p) => [
        p.enrolmentId,
        p,
      ]),
    );
    return rows.map(({ enrolment: e, event, organisation, rank, condition: c }) => ({
      enrolmentId: e.id,
      event: { ...event, organisation },
      rank: toEventRank(rank),
      enrolledAt: e.enrolledAt.toISOString(),
      withdrawnAt: e.withdrawnAt ? e.withdrawnAt.toISOString() : null,
      result: e.result,
      score: e.score,
      resultAt: e.resultAt ? e.resultAt.toISOString() : null,
      examinerName: e.examinerName,
      recorded: {
        firstName: e.taidokaFirstName,
        lastName: e.taidokaLastName,
        name: e.taidokaName,
        dateOfBirth: e.taidokaBirthDate,
        sex: e.taidokaSex,
        club: e.clubName,
        appliedGrade: e.appliedGrade,
        resultGrade: e.resultGrade,
      },
      condition: c
        ? {
            description: c.description,
            deadline: c.deadline,
            status: c.status,
            resolvedAt: c.resolvedAt ? c.resolvedAt.toISOString() : null,
            resolutionNote: c.resolutionNote,
          }
        : null,
      protocol: exportProtocol(protocols.get(e.id), e.protocolForm, e.protocolFormVersion),
    }));
  }

  /** Active conditions the caller follows up as examiner, or their own as taidoka. */
  async listConditions(
    actor: AuthenticatedUser,
    query: ListGradingConditionsQuery,
  ): Promise<GradingConditionListItem[]> {
    const ctx = this.context(actor);
    const rows = await this.repo.listActiveConditions(
      query.scope === 'own' ? { taidokaId: actor.id } : { responsibleId: actor.id },
    );
    const out: GradingConditionListItem[] = [];
    for (const r of rows) {
      out.push({
        condition: await this.toApiCondition(
          ctx,
          { id: r.event.id, organisationId: r.event.organisation.id },
          { userId: r.enrolmentUserId, rankId: r.enrolmentRankId },
          r.condition,
        ),
        enrolmentId: r.enrolmentId,
        taidokaName: r.taidokaName,
        rank: toEventRank(r.rank),
        event: r.event,
      });
    }
    return out;
  }

  // ---------- rules ----------

  private context(actor: AuthenticatedUser): Ctx {
    return { actor, ancestors: new Map(), members: new Map(), examined: null, caps: new Map() };
  }

  /** The events the caller examines at, loaded once per call. */
  private async examinedEvents(ctx: Ctx): Promise<Set<string>> {
    ctx.examined ??= await this.repo.eventIdsExaminedBy(ctx.actor.id);
    return ctx.examined;
  }

  /** The caps of the caller's appointments that cover an event of `organisationId`. */
  private async capsFor(ctx: Ctx, organisationId: string): Promise<string[]> {
    let caps = ctx.caps.get(organisationId);
    if (!caps) {
      const rows = await this.examiners.coveringAppointments(
        ctx.actor.id,
        await this.ancestors(ctx, organisationId),
      );
      caps = rows.map((r) => r.maxRankId);
      ctx.caps.set(organisationId, caps);
    }
    return caps;
  }

  private async resolveDenialFor(
    ctx: Ctx,
    event: { id: string; organisationId: string },
    e: { userId: string | null; rankId: string },
    c: ConditionRow,
  ) {
    return resolveDenial({
      condition: c,
      enrolment: e,
      actor: { id: ctx.actor.id, isSysadmin: ctx.actor.role === 'sysadmin' },
      isEventExaminer: (await this.examinedEvents(ctx)).has(event.id),
      capRankIds: await this.capsFor(ctx, event.organisationId),
      ranks: await this.ranks.list(),
    });
  }

  private async reportDenialFor(ctx: Ctx, event: EventRow, e: EnrolmentRow) {
    return reportDenial({
      today: todayIso(),
      event,
      enrolment: e,
      actor: { id: ctx.actor.id, isSysadmin: ctx.actor.role === 'sysadmin' },
      isEventExaminer: (await this.examinedEvents(ctx)).has(event.id),
      capRankIds: await this.capsFor(ctx, event.organisationId),
      ranks: await this.ranks.list(),
    });
  }

  private async ancestors(ctx: Ctx, organisationId: string): Promise<string[]> {
    let ids = ctx.ancestors.get(organisationId);
    if (!ids) {
      ids = await this.organisations.getAncestorIds(organisationId);
      ctx.ancestors.set(organisationId, ids);
    }
    return ids;
  }

  private async memberOrganisationIds(ctx: Ctx, userId: string): Promise<string[]> {
    if (userId === ctx.actor.id) return ctx.actor.memberships.map((m) => m.organisationId);
    let ids = ctx.members.get(userId);
    if (!ids) {
      ids = await this.memberships.listOrganisationIdsForUser(userId);
      ctx.members.set(userId, ids);
    }
    return ids;
  }

  /** Whether any of the organisations lies within the event's scope (its organisation or below). */
  private async inScope(
    ctx: Ctx,
    event: EventRow,
    organisationIds: readonly string[],
  ): Promise<boolean> {
    for (const id of organisationIds) {
      if ((await this.ancestors(ctx, id)).includes(event.organisationId)) return true;
    }
    return false;
  }

  private canManage(ctx: Ctx, event: { organisationId: string }): boolean {
    return this.abilities
      .createForUser(ctx.actor)
      .can('update', { __caslSubjectType__: 'GradingEvent', organisationId: event.organisationId });
  }

  private assertCanManageOrganisation(ctx: Ctx, organisationId: string): void {
    if (!this.canManage(ctx, { organisationId })) {
      throw new ForbiddenException({
        error: {
          code: ErrorCodes.FORBIDDEN,
          message: 'Only the organisation’s admins and instructors may manage its gradings.',
        },
      });
    }
  }

  private async isVisible(ctx: Ctx, event: EventRow): Promise<boolean> {
    if (this.canManage(ctx, event)) return true;
    if ((await this.examinedEvents(ctx)).has(event.id)) return true;
    if (event.status === 'draft') return false;
    if (event.organisation.type !== 'club') return true;
    const own = ctx.actor.memberships.map((m) => m.organisationId);
    if (await this.inScope(ctx, event, own)) return true;
    // Instructors and admins of the organisations above the club.
    const above = await this.ancestors(ctx, event.organisationId);
    return ctx.actor.memberships.some(
      (m) => isManagerRole(m.role) && above.includes(m.organisationId),
    );
  }

  private async filterVisible(ctx: Ctx, rows: EventRow[]): Promise<EventRow[]> {
    const out: EventRow[] = [];
    for (const row of rows) if (await this.isVisible(ctx, row)) out.push(row);
    return out;
  }

  private async loadVisible(ctx: Ctx, id: string): Promise<EventRow> {
    const row = await this.repo.findEvent(id);
    if (!row || !(await this.isVisible(ctx, row))) {
      throw new NotFoundException({
        error: { code: ErrorCodes.NOT_FOUND, message: 'Grading event not found.' },
      });
    }
    return row;
  }

  private async loadManaged(ctx: Ctx, id: string): Promise<EventRow> {
    const row = await this.loadVisible(ctx, id);
    this.assertCanManageOrganisation(ctx, row.organisationId);
    return row;
  }

  /**
   * Whether the caller may enrol a member of `memberOrganisationId`: the
   * organisation is within the event's scope, and the caller organises the
   * event or is an instructor or admin of that organisation or one above it.
   */
  private async mayEnrolMember(
    ctx: Ctx,
    event: EventRow,
    memberOrganisationId: string,
  ): Promise<boolean> {
    const chain = await this.ancestors(ctx, memberOrganisationId);
    if (!chain.includes(event.organisationId)) return false;
    if (ctx.actor.role === 'sysadmin' || this.canManage(ctx, event)) return true;
    return ctx.actor.memberships.some(
      (m) => isManagerRole(m.role) && chain.includes(m.organisationId),
    );
  }

  private async canEnrolUser(ctx: Ctx, event: EventRow, userId: string): Promise<boolean> {
    for (const orgId of await this.memberOrganisationIds(ctx, userId)) {
      if (await this.mayEnrolMember(ctx, event, orgId)) return true;
    }
    return false;
  }

  /** Whether the caller may enrol anybody else in the event. */
  private async canEnrolOthers(ctx: Ctx, event: EventRow): Promise<boolean> {
    if (ctx.actor.role === 'sysadmin' || this.canManage(ctx, event)) return true;
    for (const m of ctx.actor.memberships) {
      if (!isManagerRole(m.role)) continue;
      // An instructor or admin anywhere inside the scope, or above it.
      const chain = await this.ancestors(ctx, m.organisationId);
      const above = await this.ancestors(ctx, event.organisationId);
      if (chain.includes(event.organisationId) || above.includes(m.organisationId)) return true;
    }
    return false;
  }

  private async canWithdraw(ctx: Ctx, event: EventRow, e: EnrolmentRow): Promise<boolean> {
    if (e.result !== null) return false;
    if (e.userId === ctx.actor.id) return true;
    if (this.canManage(ctx, event)) return true;
    return e.userId !== null && (await this.canEnrolUser(ctx, event, e.userId));
  }

  private async assertRanksInLadder(
    ctx: Ctx,
    organisationId: string,
    rankIds: readonly string[],
  ): Promise<void> {
    const ladder = ladderFor(await this.ranks.list(), await this.ancestors(ctx, organisationId));
    const ids = new Set(ladder.map((r) => r.id));
    if (!rankIds.every((id) => ids.has(id))) {
      throw new BadRequestException({
        error: {
          code: ErrorCodes.RANK_NOT_IN_LADDER,
          message: 'Every rank must belong to the organisation’s rank ladder.',
        },
      });
    }
  }

  // ---------- mapping ----------

  private async toApiList(ctx: Ctx, rows: EventRow[]): Promise<GradingEvent[]> {
    const ids = rows.map((r) => r.id);
    const [ranks, counts, mine, allRanks, latest, held] = await Promise.all([
      this.repo.ranksForEvents(ids),
      this.repo.activeEnrolmentCounts(ids),
      this.repo.activeEnrolmentsForUser(ctx.actor.id, ids),
      this.ranks.list(),
      this.rankHistory.latestPassedRankId(ctx.actor.id),
      this.rankHistory.passedRankIds(ctx.actor.id),
    ]);
    const ranksByEvent = groupRanks(ranks);
    const myConditions = await this.repo.conditionsForEnrolments(mine.map((e) => e.id));
    const own = ctx.actor.memberships.map((m) => m.organisationId);
    const today = todayIso();
    const out: GradingEvent[] = [];
    for (const row of rows) {
      const eventRanks = ranksByEvent.get(row.id) ?? [];
      const myRow = mine.find((e) => e.eventId === row.id) ?? null;
      const open = enrolmentOpen(row, today);
      out.push({
        id: row.id,
        organisation: row.organisation,
        date: row.date,
        startsAt: row.startsAt ? row.startsAt.slice(0, 5) : null,
        location: row.location,
        title: row.title,
        notes: row.notes,
        enrolmentClosesOn: row.enrolmentClosesOn,
        status: row.status,
        ranks: eventRanks,
        enrolmentOpen: open,
        myEnrolment: myRow
          ? await this.toApiEnrolment(ctx, row, myRow, myConditions.get(myRow.id) ?? null)
          : null,
        suggestedRankId: suggestNextRank(allRanks, latest, eventRanks),
        heldRankIds: heldOf(allRanks, held, eventRanks),
        canEnrolSelf:
          open &&
          myRow === null &&
          eventRanks.some((r) => !heldOrBelow(allRanks, r.id, held)) &&
          (await this.inScope(ctx, row, own)),
        canEnrolOthers: open && (await this.canEnrolOthers(ctx, row)),
        canManage: this.canManage(ctx, row),
        enrolmentCount: counts.get(row.id) ?? 0,
      });
    }
    return out;
  }

  private async toApiEnrolment(
    ctx: Ctx,
    event: EventRow,
    e: EnrolmentRow,
    condition: ConditionRow | null,
  ): Promise<GradingEnrolment> {
    return {
      id: e.id,
      userId: e.userId,
      userName: e.userName ?? e.userEmail,
      club: e.club,
      rank: toEventRank(e.rank),
      enrolledByUserId: e.enrolledByUserId,
      enrolledAt: e.enrolledAt.toISOString(),
      isGuest: e.guestApplicationId !== null && e.userId === null,
      canWithdraw: event.date >= todayIso() && (await this.canWithdraw(ctx, event, e)),
      result: e.result,
      score: e.score,
      resultAt: e.resultAt ? e.resultAt.toISOString() : null,
      resultByName: e.examinerName,
      canReport:
        (condition === null || condition.status === 'active') &&
        (await this.reportDenialFor(ctx, event, e)) === null,
      condition: condition ? await this.toApiCondition(ctx, event, e, condition) : null,
      twoStepRank: null,
      twoSteps: e.twoStepRankId !== null,
      approvedProtocol: null,
    };
  }

  /**
   * The rank a two-step pass registers, when the examiner asks for one: the
   * taidoka may pass two steps (see `twoStepRankId`) and the score reaches
   * the federation's two-step threshold. Refused otherwise.
   */
  private async twoStepTarget(
    event: EventRow,
    enrolment: EnrolmentRow,
    score: number | null,
  ): Promise<string> {
    const thresholds = await this.organisations.gradingThresholdsFor(event.organisationId);
    const target = await (await this.twoStepRanks())(event, { ...enrolment, twoStepRankId: null });
    if (
      !target ||
      score === null ||
      thresholds.doubleFrom === null ||
      score < thresholds.doubleFrom
    ) {
      throw new BadRequestException({
        error: {
          code: ErrorCodes.TWO_STEPS_NOT_ALLOWED,
          message:
            'Two steps need a taidoka holding a mon grade or at most 3 kyu, and a score that reaches the two-step threshold.',
          params: thresholds.doubleFrom === null ? {} : { doubleFrom: thresholds.doubleFrom },
        },
      });
    }
    return target.id;
  }

  /**
   * The rank a two-step pass registers for an enrolment: the one it
   * registered, once the examiner passed the taidoka two steps, else the one
   * it could (see `twoStepRankId`), from the grade held before the grading.
   */
  private async twoStepRanks(): Promise<
    (event: EventRow, e: EnrolmentRow) => Promise<GradingEventRank | null>
  > {
    const systems = new Map((await this.beltSystems.list()).map((s) => [s.id, s.code]));
    const all = await this.ranks.list();
    const byId = new Map(all.map((r) => [r.id, r]));
    const ranks: TwoStepRank[] = all.map((r) => {
      const code = systems.get(r.systemId);
      return {
        id: r.id,
        nextRankId: r.nextRankId,
        system: code === 'kyu' || code === 'mon' ? code : 'other',
        level: r.level,
        twoStepAllowed: r.twoStepAllowed,
      };
    });
    return async (event, e) => {
      let id = e.twoStepRankId;
      if (id === null && e.userId) {
        const held = await this.rankHistory.passedRankBefore(e.userId, event.date, event.id);
        id = twoStepRankId(ranks, e.rankId, held);
      } else if (id === null && e.guestApplicationId) {
        id = twoStepRankId(ranks, e.rankId, e.guestHeldRankId);
      }
      const rank = id ? byId.get(id) : undefined;
      return rank ? toEventRank(rank) : null;
    };
  }

  private async toApiCondition(
    ctx: Ctx,
    event: { id: string; organisationId: string },
    e: { userId: string | null; rankId: string },
    c: ConditionRow,
  ): Promise<GradingCondition> {
    return {
      id: c.id,
      description: c.description,
      deadline: c.deadline,
      status: c.status,
      responsibleExaminerName: c.responsibleExaminerName,
      resolvedAt: c.resolvedAt ? c.resolvedAt.toISOString() : null,
      resolvedByName: c.resolvedByName,
      resolutionNote: c.resolutionNote,
      canResolve: (await this.resolveDenialFor(ctx, event, e, c)) === null,
    };
  }

  private record(
    tx: DrizzleExecutor,
    actor: AuthenticatedUser,
    entityType: string,
    entityId: string,
    action: 'create' | 'update' | 'delete',
    before: unknown,
    after: unknown,
  ): Promise<void> {
    return this.audit.record({
      tx,
      entityType,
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

/** What the caller may do with an enrolment's protocols; see `protocolAccess`. */
export interface ProtocolAccess {
  event: { id: string; date: string; organisationId: string };
  enrolment: {
    id: string;
    userId: string | null;
    userName: string | null;
    club: GradingEnrolment['club'];
    rank: GradingEventRank;
    protocolForm: ChecklistForm | null;
    protocolFormVersion: string | null;
  };
  heldRank: GradingEventRank | null;
  /** The form a new protocol starts from: the rank's default. */
  defaultForm: ChecklistForm;
  /** Why the caller may not record a protocol, or null when they may. */
  recordDenial: ReportDenial | null;
  isExaminer: boolean;
  /** The head examiner, or any examiner when the grading has no head. */
  isHead: boolean;
  /** Examiners, organisers and sysadmins read every protocol. */
  canReadAll: boolean;
  isSysadmin: boolean;
}

interface Ctx {
  actor: AuthenticatedUser;
  /** Organisation id → [self, parent, …, root], loaded once per call. */
  ancestors: Map<string, string[]>;
  /** User id → the organisations they are a member of. */
  members: Map<string, string[]>;
  /** The events the caller examines at, once loaded. */
  examined: Set<string> | null;
  /** Organisation id → caps of the caller's appointments covering its events. */
  caps: Map<string, string[]>;
}

export const REPORT_DENIAL_MESSAGES = {
  GRADING_EVENT_CANCELLED: 'The grading is cancelled.',
  RESULT_BEFORE_GRADING_DATE: 'Results are reported from the grading date on.',
  RESULT_ALREADY_REPORTED:
    'Another examiner reported this result; only they or a sysadmin may change it.',
  NOT_EVENT_EXAMINER: 'Only the grading’s examiners report its results.',
  CANNOT_GRADE_SELF: 'An examiner never reports their own result.',
  EXAMINER_CAP_TOO_LOW: 'Your examiner appointment does not reach this rank.',
} as const;

/** The offered ranks the taidoka holds or that are below one they hold. */
function heldOf(
  ladder: readonly LadderRank[],
  held: Set<string>,
  offered: readonly { id: string }[],
): string[] {
  return offered.filter((r) => heldOrBelow(ladder, r.id, held)).map((r) => r.id);
}

function names(o: Names): Names {
  return { nameEn: o.nameEn, nameSv: o.nameSv, nameFi: o.nameFi };
}

function groupRanks(rows: EventRankRow[]): Map<string, GradingEventRank[]> {
  const map = new Map<string, GradingEventRank[]>();
  for (const r of rows) map.set(r.eventId, [...(map.get(r.eventId) ?? []), toEventRank(r)]);
  return map;
}

function eventColumns(input: SaveGradingEventInput) {
  return {
    date: input.date,
    startsAt: input.startsAt ?? null,
    location: input.location ?? null,
    title: input.title ?? null,
    notes: input.notes ?? null,
    enrolmentClosesOn: input.enrolmentClosesOn ?? null,
    status: input.status,
  };
}

/** An approved protocol as the taidoka's own data export carries it. */
function exportProtocol(
  p: ProtocolRow | undefined,
  form: ChecklistForm | null,
  formVersion: string | null,
): GradingResultExport['protocol'] {
  if (!p?.approvedAt) return null;
  return {
    form: form ?? DEFAULT_CHECKLIST_FORM,
    formVersion: formVersion ?? CURRENT_CHECKLIST_VERSION,
    examinerName: p.examinerName,
    technicalScore: p.technicalScore,
    writtenScore: p.writtenScore,
    marks: p.marks.map((m) => ({ checkpointKey: m.checkpointKey, points: m.points })),
    notes: p.notes,
    goodPoints: p.goodPoints,
    badPoints: p.badPoints,
    generalComment: p.generalComment,
    approvedAt: p.approvedAt.toISOString(),
  };
}
