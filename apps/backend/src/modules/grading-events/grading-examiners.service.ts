import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ErrorCodes } from '@repo/contracts/errors';
import {
  type AppointGradingExaminerInput,
  type GradingEventOrganiserOption,
  type GradingExaminerAppointment,
  type GradingExaminerCandidate,
} from '@repo/contracts/grading-events';

import { AbilityFactory } from '../../infrastructure/ability/ability.factory.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { AuditLogService } from '../audit-log/audit-log.service.js';
import { BeltRanksService } from '../belt-catalog/belt-ranks.service.js';
import { OrganisationsService } from '../organisations/organisations.service.js';
import { RankHistoryService } from '../rank-history/rank-history.service.js';

import { GradingEventsRepository } from './grading-events.repository.js';
import { appointmentCovers, ladderFor } from './grading-events.rules.js';
import { type AppointmentRow, GradingExaminersRepository } from './grading-examiners.repository.js';
import { toEventRank } from './grading-mapping.js';

const FEDERATION_TYPES = new Set(['national_federation', 'international_federation']);

/**
 * The examiner register (plan 2026-12-08-grading-events §4 "Examiner
 * register", phase 2): a national or international federation appoints its
 * official examiners, each with the highest rank they may grade to (§9 D1,
 * prefilled from the examiner's latest passed grading). An appointment covers
 * the federation's gradings and its clubs'; an international one covers every
 * grading. Revoking keeps the row and the results already reported.
 *
 * The controller's CASL gate lets orgadmins and sysadmins in; here the
 * appointing organisation is checked to be one the caller administers and a
 * federation, as Hard Rule 2 asks.
 */
@Injectable()
export class GradingExaminersService {
  constructor(
    private readonly repo: GradingExaminersRepository,
    private readonly events: GradingEventsRepository,
    private readonly organisations: OrganisationsService,
    private readonly ranks: BeltRanksService,
    private readonly rankHistory: RankHistoryService,
    private readonly abilities: AbilityFactory,
    private readonly audit: AuditLogService,
  ) {}

  /** The federations whose register the caller keeps, with their rank ladders. */
  async federations(actor: AuthenticatedUser): Promise<GradingEventOrganiserOption[]> {
    const ability = this.abilities.createForUser(actor);
    const allRanks = await this.ranks.list();
    const out: GradingEventOrganiserOption[] = [];
    for (const org of await this.organisations.listAll()) {
      if (!FEDERATION_TYPES.has(org.type)) continue;
      if (
        !ability.can('create', { __caslSubjectType__: 'GradingExaminer', organisationId: org.id })
      )
        continue;
      const ladder = ladderFor(allRanks, await this.organisations.getAncestorIds(org.id));
      out.push({
        id: org.id,
        type: org.type,
        nameEn: org.nameEn,
        nameSv: org.nameSv,
        nameFi: org.nameFi,
        ranks: ladder.map(toEventRank),
      });
    }
    return out;
  }

  async list(
    actor: AuthenticatedUser,
    organisationId: string,
  ): Promise<GradingExaminerAppointment[]> {
    this.assertKeepsRegister(actor, organisationId);
    const rows = await this.repo.listActiveForOrganisation(organisationId);
    return rows.map(toApi);
  }

  /** The caller's own active appointments. */
  async mine(actor: AuthenticatedUser): Promise<GradingExaminerAppointment[]> {
    return (await this.repo.listActiveForUser(actor.id)).map(toApi);
  }

  /** Members of the federation and its clubs, who can be appointed. */
  async candidates(
    actor: AuthenticatedUser,
    organisationId: string,
  ): Promise<GradingExaminerCandidate[]> {
    this.assertKeepsRegister(actor, organisationId);
    const members = await this.events.membersInSubtree(organisationId);
    const byUser = new Map<string, GradingExaminerCandidate>();
    for (const m of members) {
      if (byUser.has(m.userId)) continue;
      byUser.set(m.userId, {
        userId: m.userId,
        name: m.name,
        email: m.email,
        latestRankId: await this.rankHistory.latestPassedRankId(m.userId),
      });
    }
    return [...byUser.values()].sort((a, b) =>
      (a.name ?? a.email).localeCompare(b.name ?? b.email),
    );
  }

  /** Appoints an examiner, replacing their active appointment in the federation (a new cap). */
  async appoint(
    actor: AuthenticatedUser,
    input: AppointGradingExaminerInput,
  ): Promise<GradingExaminerAppointment> {
    this.assertKeepsRegister(actor, input.organisationId);
    const org = (await this.organisations.listAll()).find((o) => o.id === input.organisationId);
    if (!org || !FEDERATION_TYPES.has(org.type)) {
      throw new BadRequestException({
        error: {
          code: ErrorCodes.NOT_A_FEDERATION,
          message: 'Only national and international federations appoint examiners.',
        },
      });
    }
    const ladder = ladderFor(
      await this.ranks.list(),
      await this.organisations.getAncestorIds(org.id),
    );
    if (!ladder.some((r) => r.id === input.maxRankId)) {
      throw new BadRequestException({
        error: {
          code: ErrorCodes.RANK_NOT_IN_LADDER,
          message: 'The cap must be a rank of the federation’s rank ladder.',
        },
      });
    }
    const members = await this.events.membersInSubtree(org.id);
    if (!members.some((m) => m.userId === input.userId)) {
      throw new BadRequestException({
        error: {
          code: ErrorCodes.NOT_IN_GRADING_SCOPE,
          message: 'An examiner must be a member of the federation or one of its clubs.',
        },
      });
    }
    const id = await this.events.transaction(async (tx) => {
      const previous = await this.repo.revokeActiveFor(tx, org.id, input.userId, actor.id);
      const newId = await this.repo.insert(tx, {
        organisationId: org.id,
        userId: input.userId,
        maxRankId: input.maxRankId,
        appointedByUserId: actor.id,
      });
      await this.audit.record({
        tx,
        entityType: 'grading_examiner',
        entityId: newId,
        action: 'create',
        userId: actor.id,
        impersonatedById: actor.impersonatedBy ?? null,
        actingUserId: null,
        before: previous,
        after: input,
      });
      return newId;
    });
    return toApi((await this.repo.findActive(id))!);
  }

  async revoke(actor: AuthenticatedUser, id: string): Promise<void> {
    const row = await this.repo.findActive(id);
    if (!row) {
      throw new NotFoundException({
        error: { code: ErrorCodes.NOT_FOUND, message: 'Appointment not found.' },
      });
    }
    this.assertKeepsRegister(actor, row.organisationId);
    await this.events.transaction(async (tx) => {
      await this.repo.revoke(tx, id, actor.id);
      await this.audit.record({
        tx,
        entityType: 'grading_examiner',
        entityId: id,
        action: 'delete',
        userId: actor.id,
        impersonatedById: actor.impersonatedBy ?? null,
        actingUserId: null,
        before: row,
        after: null,
      });
    });
  }

  // ---------- for grading events ----------

  /** The user's active appointments that cover an event organised under `eventAncestors`. */
  async coveringAppointments(
    userId: string,
    eventAncestors: readonly string[],
  ): Promise<AppointmentRow[]> {
    const rows = await this.repo.listActiveForUser(userId);
    return rows.filter((r) => appointmentCovers(r.organisation, eventAncestors));
  }

  /**
   * Every appointment covering an event, one per examiner: the one from the
   * nearest federation above the event, an international one last.
   */
  async coveringByExaminer(eventAncestors: readonly string[]): Promise<AppointmentRow[]> {
    const rank = (r: AppointmentRow) => {
      const i = eventAncestors.indexOf(r.organisationId);
      return i === -1 ? Number.MAX_SAFE_INTEGER : i;
    };
    const rows = (await this.repo.listActive())
      .filter((r) => appointmentCovers(r.organisation, eventAncestors))
      .sort((a, b) => rank(a) - rank(b));
    const byUser = new Map<string, AppointmentRow>();
    for (const r of rows) if (!byUser.has(r.userId)) byUser.set(r.userId, r);
    return [...byUser.values()];
  }

  private assertKeepsRegister(actor: AuthenticatedUser, organisationId: string): void {
    const ok = this.abilities
      .createForUser(actor)
      .can('manage', { __caslSubjectType__: 'GradingExaminer', organisationId });
    if (!ok) {
      throw new ForbiddenException({
        error: {
          code: ErrorCodes.FORBIDDEN,
          message: 'Only the federation’s admins keep its examiner register.',
        },
      });
    }
  }
}

function toApi(r: AppointmentRow): GradingExaminerAppointment {
  return {
    id: r.id,
    organisation: r.organisation,
    userId: r.userId,
    name: r.userName,
    email: r.userEmail,
    maxRank: toEventRank(r.maxRank),
    appointedAt: r.appointedAt.toISOString(),
    appointedByName: r.appointedByName,
  };
}
