import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ErrorCodes } from '@repo/contracts/errors';
import {
  type CreateGradingEnrolmentInput,
  type GradingEnrolment,
  type GradingEnrolmentCandidate,
  type GradingEvent,
  type GradingEventDetail,
  type GradingEventOrganiserOption,
  type GradingEventRank,
  type ListGradingEventsQuery,
  type NextGradingEventResponse,
  type SaveGradingEventInput,
} from '@repo/contracts/grading-events';
import { type BeltRank } from '@repo/contracts/ranks';

import { AbilityFactory } from '../../infrastructure/ability/ability.factory.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { type DrizzleExecutor } from '../../infrastructure/database/client.js';
import { AuditLogService } from '../audit-log/audit-log.service.js';
import { BeltRanksService } from '../belt-catalog/belt-ranks.service.js';
import { MembershipsService } from '../memberships/memberships.service.js';
import { OrganisationsService } from '../organisations/organisations.service.js';
import { RankHistoryService } from '../rank-history/rank-history.service.js';

import {
  type EnrolmentRow,
  type EventRankRow,
  type EventRow,
  GradingEventsRepository,
  type Names,
  type RankSummary,
} from './grading-events.repository.js';
import {
  enrolmentOpen,
  isManagerRole,
  ladderFor,
  suggestNextRank,
  todayIso,
} from './grading-events.rules.js';

/**
 * Grading events, phase 1 (docs/superpowers/plans/2026-12-08-grading-events.md):
 * events with the ranks that can be graded to, their visibility, and
 * enrolment by the taidoka or by an instructor or admin.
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
    private readonly rankHistory: RankHistoryService,
    private readonly abilities: AbilityFactory,
    private readonly audit: AuditLogService,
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
    const all = await this.repo.activeEnrolmentsForEvent(id);
    const enrolments: GradingEnrolment[] = [];
    for (const e of all) {
      if (
        canManage ||
        e.userId === actor.id ||
        (e.userId && (await this.canEnrolUser(ctx, row, e.userId)))
      ) {
        enrolments.push(await this.toApiEnrolment(ctx, row, e));
      }
    }
    return { ...event!, enrolments };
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

  // ---------- rules ----------

  private context(actor: AuthenticatedUser): Ctx {
    return { actor, ancestors: new Map(), members: new Map() };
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
    const [ranks, counts, mine, allRanks, latest] = await Promise.all([
      this.repo.ranksForEvents(ids),
      this.repo.activeEnrolmentCounts(ids),
      this.repo.activeEnrolmentsForUser(ctx.actor.id, ids),
      this.ranks.list(),
      this.rankHistory.latestPassedRankId(ctx.actor.id),
    ]);
    const ranksByEvent = groupRanks(ranks);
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
        myEnrolment: myRow ? await this.toApiEnrolment(ctx, row, myRow) : null,
        suggestedRankId: suggestNextRank(allRanks, latest, eventRanks),
        canEnrolSelf: open && myRow === null && (await this.inScope(ctx, row, own)),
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
  ): Promise<GradingEnrolment> {
    return {
      id: e.id,
      userId: e.userId,
      userName: e.userName ?? e.userEmail,
      club: e.club,
      rank: toEventRank(e.rank),
      enrolledByUserId: e.enrolledByUserId,
      enrolledAt: e.enrolledAt.toISOString(),
      canWithdraw: event.date >= todayIso() && (await this.canWithdraw(ctx, event, e)),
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

interface Ctx {
  actor: AuthenticatedUser;
  /** Organisation id → [self, parent, …, root], loaded once per call. */
  ancestors: Map<string, string[]>;
  /** User id → the organisations they are a member of. */
  members: Map<string, string[]>;
}

function toEventRank(r: BeltRank | RankSummary): GradingEventRank {
  return {
    id: r.id,
    systemId: r.systemId,
    level: r.level,
    nameRomaji: r.nameRomaji,
    nameEn: r.nameEn,
    nameSv: r.nameSv,
    nameFi: r.nameFi,
  };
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
