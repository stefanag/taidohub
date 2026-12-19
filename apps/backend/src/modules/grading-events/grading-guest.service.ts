import { createHash, randomBytes } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ErrorCodes } from '@repo/contracts/errors';
import {
  GUEST_ENROLMENT_MIN_AGE,
  type GradingGuestApplication,
  type GradingGuestApplicationInput,
  type GradingGuestApplicationView,
  type GradingGuestApplyResponse,
  type GradingGuestForm,
  type GradingGuestLink,
  type GuestGradingClaim,
} from '@repo/contracts/grading-events';
import { type LegalLocale } from '@repo/contracts/legal-documents';
import { ageOn } from '@repo/contracts/registration';

import { AbilityFactory } from '../../infrastructure/ability/ability.factory.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { AuditLogService } from '../audit-log/audit-log.service.js';
import { BeltRanksService } from '../belt-catalog/belt-ranks.service.js';
import { LegalDocumentsService } from '../legal-documents/legal-documents.service.js';
import { OrganisationsService } from '../organisations/organisations.service.js';
import { RankHistoryService } from '../rank-history/rank-history.service.js';
import { FixedWindowLimiter } from '../registration/rate-limiter.js';

import { type EventRow, GradingEventsRepository } from './grading-events.repository.js';
import { enrolmentOpen, heldOrBelow, todayIso } from './grading-events.rules.js';
import { GradingGuestMailer } from './grading-guest.mailer.js';
import { type GuestApplicationRow, GradingGuestRepository } from './grading-guest.repository.js';
import { toEventRank } from './grading-mapping.js';

/** How long a guest has to confirm their address. */
const CONFIRM_TTL_MS = 24 * 60 * 60 * 1000;
/** Decision 7: the guest's email and tokens are kept 12 months after the grading. */
const RETENTION_MONTHS = 12;

export const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');
const newToken = (): string => randomBytes(32).toString('base64url');

const notFound = (message = 'This link is not valid.') =>
  new NotFoundException({ error: { code: ErrorCodes.GUEST_LINK_INVALID, message } });
const tokenInvalid = () =>
  new NotFoundException({
    error: {
      code: ErrorCodes.GUEST_TOKEN_INVALID,
      message: 'This link is invalid or has expired.',
    },
  });

/**
 * Enrolment in a grading through its shared link, without an account
 * (docs/superpowers/plans/2026-12-19-guest-grading-enrolment.md).
 *
 * Who may do what:
 *  - Anyone with the link: see the form and apply (rate limited per client).
 *  - The holder of a confirmation link: confirm the address (→ pending).
 *  - The holder of a manage link: see the application and withdraw it before
 *    the grading day.
 *  - The event's organisers (`canManage`): turn the link on, renew or off it.
 *  - The event's examiners, and nobody else (decision 5, not even sysadmin
 *    unless they examine at it): list, approve and decline applications.
 *  - A signed-in user with a verified email: attach approved guest gradings
 *    with that email to their account.
 * The controllers' CASL gates check the action; the rest is checked here on
 * the concrete event, as Hard Rule 2 asks.
 */
@Injectable()
export class GradingGuestService {
  private readonly logger = new Logger(GradingGuestService.name);
  private readonly limiter = new FixedWindowLimiter(10, 15 * 60 * 1000);

  constructor(
    private readonly guests: GradingGuestRepository,
    private readonly events: GradingEventsRepository,
    private readonly organisations: OrganisationsService,
    private readonly ranks: BeltRanksService,
    private readonly rankHistory: RankHistoryService,
    private readonly legal: LegalDocumentsService,
    private readonly abilities: AbilityFactory,
    private readonly audit: AuditLogService,
    private readonly mailer: GradingGuestMailer,
  ) {}

  // ---------- public, by the shared link ----------

  async form(token: string, locale?: LegalLocale): Promise<GradingGuestForm> {
    const event = await this.openEvent(token);
    const offered = await this.events.ranksForEvents([event.id]);
    const systems = [...new Set(offered.map((r) => r.systemId))];
    const privacy = (await this.legal.applicableForSelfRegistration(locale)).documents.find(
      (d) => d.kind === 'privacy',
    );
    return {
      event: this.publicEvent(event),
      ranks: offered.map(toEventRank),
      ladder: (await this.guests.ladderRanks(systems)).map(toEventRank),
      clubs: await this.clubsInScope(event),
      enrolmentClosesOn: event.enrolmentClosesOn,
      privacy: privacy ?? null,
    };
  }

  async apply(
    token: string,
    input: GradingGuestApplicationInput,
    clientKey: string,
  ): Promise<GradingGuestApplyResponse> {
    if (!this.limiter.allow(clientKey)) {
      throw new HttpException(
        {
          error: { code: ErrorCodes.RATE_LIMITED, message: 'Too many attempts. Try again later.' },
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const event = await this.openEvent(token);
    const today = todayIso();
    if (input.birthDate > today || ageOn(input.birthDate, today) < GUEST_ENROLMENT_MIN_AGE) {
      throw new BadRequestException({
        error: {
          code: ErrorCodes.TOO_YOUNG,
          message: `You must be at least ${GUEST_ENROLMENT_MIN_AGE} to enrol yourself. Ask your instructor to enrol you.`,
          params: { minAge: GUEST_ENROLMENT_MIN_AGE },
        },
      });
    }
    const offered = await this.events.ranksForEvents([event.id]);
    if (!offered.some((r) => r.id === input.rankId)) {
      throw new BadRequestException({
        error: {
          code: ErrorCodes.RANK_NOT_OFFERED,
          message: 'That rank is not graded at this event.',
        },
      });
    }
    const all = await this.ranks.list();
    if (input.heldRankId) {
      const systems = new Set(offered.map((r) => r.systemId));
      const held = all.find((r) => r.id === input.heldRankId);
      if (!held || !systems.has(held.systemId)) {
        throw new BadRequestException({
          error: { code: ErrorCodes.VALIDATION_FAILED, message: 'Choose a rank of this ladder.' },
        });
      }
      if (heldOrBelow(all, input.rankId, new Set([input.heldRankId]))) {
        throw new ConflictException({
          error: {
            code: ErrorCodes.RANK_ALREADY_HELD,
            message: 'The taidoka already holds that rank or a higher one.',
          },
        });
      }
    }
    if (!(await this.clubsInScope(event)).some((c) => c.id === input.clubId)) {
      throw new ForbiddenException({
        error: {
          code: ErrorCodes.NOT_IN_GRADING_SCOPE,
          message: 'This grading is for the organiser and the clubs under it.',
        },
      });
    }
    if (input.privacyVersionId) {
      const privacy = (await this.legal.applicableForSelfRegistration()).documents.find(
        (d) => d.kind === 'privacy',
      );
      if (privacy?.versionId !== input.privacyVersionId) {
        throw new BadRequestException({
          error: {
            code: ErrorCodes.LEGAL_ACKNOWLEDGEMENT_REQUIRED,
            message: 'The privacy notice has changed. Reload the page.',
          },
        });
      }
    }
    const email = input.email.trim().toLowerCase();
    // The same answer for an address that already applied: nothing to probe.
    if (await this.guests.findOpen(event.id, email)) return { status: 'confirmation_sent' };

    const tokens = { confirm: newToken(), manage: newToken() };
    let id: string;
    try {
      id = await this.guests.insert({
        eventId: event.id,
        rankId: input.rankId,
        heldRankId: input.heldRankId,
        firstName: input.firstName,
        lastName: input.lastName,
        birthDate: input.birthDate,
        sex: input.sex,
        clubOrganisationId: input.clubId,
        email,
        locale: input.locale,
        privacyVersionId: input.privacyVersionId,
        confirmTokenHash: hashToken(tokens.confirm),
        confirmExpiresAt: new Date(Date.now() + CONFIRM_TTL_MS),
        manageTokenHash: hashToken(tokens.manage),
      });
    } catch (err) {
      // A concurrent application from the same address won the unique index.
      if ((err as { code?: string }).code === '23505') return { status: 'confirmation_sent' };
      throw err;
    }
    const app = await this.guests.findById(id);
    await this.mailer.sendConfirm(app!, event, tokens);
    return { status: 'confirmation_sent' };
  }

  async confirm(token: string): Promise<GradingGuestApplicationView> {
    const app = await this.guests.findByConfirmHash(hashToken(token));
    if (!app) throw tokenInvalid();
    if (app.status === 'unconfirmed') {
      if (!app.confirmExpiresAt || app.confirmExpiresAt < new Date()) throw tokenInvalid();
      await this.guests.transition(app.id, ['unconfirmed'], {
        status: 'pending',
        confirmedAt: new Date(),
      });
    }
    return this.view((await this.guests.findById(app.id))!);
  }

  async manage(token: string): Promise<GradingGuestApplicationView> {
    const app = await this.guests.findByManageHash(hashToken(token));
    if (!app) throw tokenInvalid();
    return this.view(app);
  }

  async withdraw(token: string): Promise<GradingGuestApplicationView> {
    const app = await this.guests.findByManageHash(hashToken(token));
    if (!app) throw tokenInvalid();
    const event = await this.events.findEvent(app.eventId);
    if (!event || !this.canWithdraw(app, event)) {
      throw new ConflictException({
        error: {
          code: ErrorCodes.GUEST_APPLICATION_DECIDED,
          message: 'This enrolment can no longer be withdrawn.',
        },
      });
    }
    await this.guests.transaction(async (tx) => {
      const moved = await this.guests.transition(
        app.id,
        ['unconfirmed', 'pending', 'approved'],
        { status: 'withdrawn' },
        tx,
      );
      if (moved && app.enrolmentId) await this.guests.withdrawEnrolment(tx, app.enrolmentId);
      await this.audit.record({
        tx,
        entityType: 'grading_guest_application',
        entityId: app.id,
        action: 'update',
        userId: null,
        impersonatedById: null,
        actingUserId: null,
        before: { status: app.status },
        after: { status: 'withdrawn' },
      });
    });
    return this.view((await this.guests.findById(app.id))!);
  }

  // ---------- the event's organisers: the link ----------

  async setLink(actor: AuthenticatedUser, eventId: string, on: boolean): Promise<GradingGuestLink> {
    const event = await this.events.findEvent(eventId);
    if (!event || !this.canManage(actor, event)) {
      throw new NotFoundException({
        error: { code: ErrorCodes.NOT_FOUND, message: 'Grading event not found.' },
      });
    }
    const token = on ? newToken() : null;
    await this.guests.transaction(async (tx) => {
      await this.guests.setLinkToken(eventId, token, tx);
      await this.audit.record({
        tx,
        entityType: 'grading_event',
        entityId: eventId,
        action: 'update',
        userId: actor.id,
        impersonatedById: actor.impersonatedBy ?? null,
        actingUserId: null,
        before: { guestLink: event.guestLinkToken !== null },
        after: { guestLink: on },
      });
    });
    return { token };
  }

  // ---------- the event's examiners: applications ----------

  async list(actor: AuthenticatedUser, eventId: string): Promise<GradingGuestApplication[]> {
    await this.examinedEvent(actor, eventId);
    return (await this.guests.listForEvent(eventId)).map((a) => this.toApi(a));
  }

  async decide(
    actor: AuthenticatedUser,
    eventId: string,
    applicationId: string,
    approve: boolean,
  ): Promise<GradingGuestApplication> {
    const event = await this.examinedEvent(actor, eventId);
    const app = await this.guests.findById(applicationId);
    if (!app || app.eventId !== eventId || app.status === 'unconfirmed') {
      throw new NotFoundException({
        error: { code: ErrorCodes.NOT_FOUND, message: 'Application not found.' },
      });
    }
    const decided = () =>
      new ConflictException({
        error: {
          code: ErrorCodes.GUEST_APPLICATION_DECIDED,
          message: 'This application is already approved, declined or withdrawn.',
        },
      });
    if (app.status !== 'pending') throw decided();
    if (approve && (event.status !== 'published' || event.date < todayIso())) {
      throw new BadRequestException({
        error: {
          code: ErrorCodes.ENROLMENT_CLOSED,
          message: 'The grading is cancelled or over; its list can no longer change.',
        },
      });
    }
    const manageToken = newToken();
    await this.guests.transaction(async (tx) => {
      let enrolmentId: string | null = null;
      if (approve) {
        enrolmentId = await this.guests.insertGuestEnrolment(tx, {
          eventId,
          rankId: app.rankId,
          enrolledByUserId: actor.id,
          taidokaName: `${app.firstName} ${app.lastName}`,
          taidokaFirstName: app.firstName,
          taidokaLastName: app.lastName,
          taidokaBirthDate: app.birthDate,
          taidokaSex: app.sex,
          clubOrganisationId: app.club?.id ?? null,
          clubName: app.club?.nameEn ?? null,
        });
      }
      const moved = await this.guests.transition(
        app.id,
        ['pending'],
        {
          status: approve ? 'approved' : 'declined',
          decidedByUserId: actor.id,
          decidedAt: new Date(),
          enrolmentId,
          manageTokenHash: hashToken(manageToken),
        },
        tx,
      );
      // Someone else decided first: the transaction (and its enrolment) rolls back.
      if (!moved) throw decided();
      await this.audit.record({
        tx,
        entityType: 'grading_guest_application',
        entityId: app.id,
        action: 'update',
        userId: actor.id,
        impersonatedById: actor.impersonatedBy ?? null,
        actingUserId: null,
        before: { status: 'pending' },
        after: { status: approve ? 'approved' : 'declined', enrolmentId },
      });
    });
    const after = (await this.guests.findById(app.id))!;
    await this.mailer.sendDecision(after, event, approve, manageToken);
    return this.toApi(after);
  }

  /** Sends a guest's result mail again after it failed. */
  async resendResult(actor: AuthenticatedUser, eventId: string, applicationId: string) {
    await this.examinedEvent(actor, eventId);
    const app = await this.guests.findById(applicationId);
    if (!app || app.eventId !== eventId || !app.enrolmentId) {
      throw new NotFoundException({
        error: { code: ErrorCodes.NOT_FOUND, message: 'Application not found.' },
      });
    }
    await this.mailer.sendResult(app.enrolmentId);
    return this.toApi((await this.guests.findById(app.id))!);
  }

  // ---------- a signed-in user: attaching guest gradings ----------

  async claims(actor: AuthenticatedUser): Promise<GuestGradingClaim[]> {
    if (!actor.emailVerified) return [];
    const rows = await this.guests.claimable(actor.email.toLowerCase());
    const out: GuestGradingClaim[] = [];
    for (const r of rows) {
      const event = await this.events.findEvent(r.application.eventId);
      const app = await this.guests.findById(r.application.id);
      if (!event || !app) continue;
      out.push({
        applicationId: r.application.id,
        event: this.publicEvent(event),
        rank: toEventRank(app.rank),
        result: r.enrolment.result,
        passed:
          r.enrolment.result === 'pass' ||
          (r.enrolment.result === 'conditional_pass' && r.conditionStatus === 'fulfilled'),
      });
    }
    return out;
  }

  async claim(actor: AuthenticatedUser, applicationId: string): Promise<void> {
    if (!actor.emailVerified) {
      throw new ForbiddenException({
        error: {
          code: ErrorCodes.GUEST_EMAIL_NOT_VERIFIED,
          message: 'Confirm your email address before attaching gradings to your account.',
        },
      });
    }
    const row = (await this.guests.claimable(actor.email.toLowerCase())).find(
      (r) => r.application.id === applicationId,
    );
    if (!row) {
      throw new NotFoundException({
        error: { code: ErrorCodes.NOT_FOUND, message: 'Nothing to attach.' },
      });
    }
    const event = await this.events.findEvent(row.application.eventId);
    if (!event) throw new NotFoundException({ error: { code: ErrorCodes.NOT_FOUND, message: '' } });
    const held = await this.rankHistory.passedRankIds(actor.id);
    const e = row.enrolment;
    const conditionPassed = e.result === 'conditional_pass' && row.conditionStatus === 'fulfilled';
    const verifier = conditionPassed ? row.conditionResolvedBy : e.resultByUserId;

    await this.guests.transaction(async (tx) => {
      if (!(await this.guests.attach(tx, e.id, actor.id))) {
        throw new ConflictException({
          error: { code: ErrorCodes.CONFLICT, message: 'This grading is already attached.' },
        });
      }
      const ids: { rankHistoryId?: string; twoStepRankHistoryId?: string } = {};
      // Register the passes as verified gradings, skipping ranks already held
      // (Review Focus 3) and passes whose examiner's account is gone.
      if ((e.result === 'pass' || conditionPassed) && verifier) {
        const record = (rankId: string) =>
          this.rankHistory.recordEventPass(
            {
              userId: actor.id,
              rankId,
              date: event.date,
              eventId: event.id,
              examinerUserId: verifier,
              examinerName: e.examinerName,
              organisationName: event.organisation.nameEn,
            },
            tx,
          );
        if (!held.has(e.rankId)) ids.rankHistoryId = await record(e.rankId);
        if (e.twoStepRankId && !held.has(e.twoStepRankId)) {
          ids.twoStepRankHistoryId = await record(e.twoStepRankId);
        }
      }
      if (Object.keys(ids).length > 0) await this.guests.setRankHistory(tx, e.id, ids);
      await this.guests.forgetContact(tx, row.application.id);
      await this.audit.record({
        tx,
        entityType: 'grading_enrolment',
        entityId: e.id,
        action: 'update',
        userId: actor.id,
        impersonatedById: actor.impersonatedBy ?? null,
        actingUserId: null,
        before: { userId: null },
        after: { userId: actor.id, guestApplicationId: row.application.id, ...ids },
      });
    });
  }

  // ---------- housekeeping ----------

  /** Decision 7, daily: erase guests' contact details 12 months after the grading. */
  @Cron('30 3 * * *')
  async eraseExpired(now: Date = new Date()): Promise<void> {
    const cutoff = new Date(now);
    cutoff.setUTCMonth(cutoff.getUTCMonth() - RETENTION_MONTHS);
    const { erased, removed } = await this.guests.eraseExpired(todayIso(cutoff), now);
    if (erased || removed) {
      this.logger.log(`Guest applications: ${erased} erased, ${removed} unconfirmed removed.`);
    }
  }

  // ---------- helpers ----------

  /** The event behind a shared link, while it takes enrolments. */
  private async openEvent(token: string): Promise<EventRow> {
    const id = await this.guests.eventIdForLinkToken(token);
    const event = id ? await this.events.findEvent(id) : null;
    if (!event || !enrolmentOpen(event, todayIso())) throw notFound();
    return event;
  }

  private async clubsInScope(event: EventRow) {
    const ids = new Set(await this.events.subtreeIds(event.organisationId));
    return (await this.organisations.listAll())
      .filter((o) => o.type === 'club' && ids.has(o.id))
      .map((o) => ({ id: o.id, nameEn: o.nameEn, nameSv: o.nameSv, nameFi: o.nameFi }))
      .sort((a, b) => a.nameEn.localeCompare(b.nameEn));
  }

  private canManage(actor: AuthenticatedUser, event: { organisationId: string }): boolean {
    return this.abilities
      .createForUser(actor)
      .can('update', { __caslSubjectType__: 'GradingEvent', organisationId: event.organisationId });
  }

  /** The event, when the caller examines at it; a 404 for everyone else. */
  private async examinedEvent(actor: AuthenticatedUser, eventId: string): Promise<EventRow> {
    const event = await this.events.findEvent(eventId);
    if (!event || !(await this.events.eventIdsExaminedBy(actor.id)).has(eventId)) {
      throw new NotFoundException({
        error: { code: ErrorCodes.NOT_FOUND, message: 'Grading event not found.' },
      });
    }
    return event;
  }

  private canWithdraw(app: GuestApplicationRow, event: EventRow): boolean {
    return ['unconfirmed', 'pending', 'approved'].includes(app.status) && todayIso() < event.date;
  }

  private publicEvent(event: EventRow) {
    return {
      id: event.id,
      title: event.title,
      date: event.date,
      startsAt: event.startsAt ? event.startsAt.slice(0, 5) : null,
      location: event.location,
      organiser: {
        nameEn: event.organisation.nameEn,
        nameSv: event.organisation.nameSv,
        nameFi: event.organisation.nameFi,
      },
    };
  }

  private async view(app: GuestApplicationRow): Promise<GradingGuestApplicationView> {
    const event = await this.events.findEvent(app.eventId);
    return {
      id: app.id,
      status: app.status,
      event: this.publicEvent(event!),
      rank: toEventRank(app.rank),
      firstName: app.firstName,
      lastName: app.lastName,
      canWithdraw: event ? this.canWithdraw(app, event) : false,
    };
  }

  private toApi(a: GuestApplicationRow): GradingGuestApplication {
    return {
      id: a.id,
      status: a.status,
      firstName: a.firstName,
      lastName: a.lastName,
      birthDate: a.birthDate,
      sex: a.sex,
      club: a.club,
      heldRank: a.heldRank ? toEventRank(a.heldRank) : null,
      rank: toEventRank(a.rank),
      email: a.email,
      createdAt: a.createdAt.toISOString(),
      confirmedAt: a.confirmedAt ? a.confirmedAt.toISOString() : null,
      decidedAt: a.decidedAt ? a.decidedAt.toISOString() : null,
      decidedByName: a.decidedByName,
      enrolmentId: a.enrolmentId,
      resultMailFailed: a.resultMailFailed,
    };
  }
}
