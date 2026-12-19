import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { type Env } from '../../config/env.schema.js';
import {
  EMAIL_SERVICE,
  type EmailService,
  type GuestGradingMailEvent,
} from '../../infrastructure/email/email.types.js';
import { BeltRanksService } from '../belt-catalog/belt-ranks.service.js';

import { type EventRow, GradingEventsRepository, type Names } from './grading-events.repository.js';
import { type GuestApplicationRow, GradingGuestRepository } from './grading-guest.repository.js';

/** A name in the recipient's language. */
export function nameIn(names: Names, locale: string): string {
  if (locale === 'sv') return names.nameSv;
  if (locale === 'fi') return names.nameFi;
  return names.nameEn;
}

/**
 * The mails to guests of a grading (plan 2026-12-19-guest-grading-enrolment).
 * A mail that cannot be sent never undoes what was saved: the result mail is
 * marked failed so an examiner can send it again.
 */
@Injectable()
export class GradingGuestMailer {
  private readonly logger = new Logger(GradingGuestMailer.name);

  constructor(
    private readonly guests: GradingGuestRepository,
    private readonly events: GradingEventsRepository,
    private readonly ranks: BeltRanksService,
    private readonly config: ConfigService<Env, true>,
    @Inject(EMAIL_SERVICE) private readonly email: EmailService,
  ) {}

  url(path: string): string {
    return new URL(path, this.config.get('WEB_APP_URL', { infer: true })).toString();
  }

  manageUrl(token: string): string {
    return this.url(`/grading-guest/manage/${token}`);
  }

  static mailEvent(event: EventRow, locale: string): GuestGradingMailEvent {
    return {
      title: event.title,
      date: event.date,
      location: event.location,
      organiser: nameIn(event.organisation, locale),
    };
  }

  async sendConfirm(
    app: GuestApplicationRow,
    event: EventRow,
    tokens: { confirm: string; manage: string },
  ): Promise<void> {
    if (!app.email) return;
    await this.email.sendGuestEnrolmentConfirm({
      to: app.email,
      locale: app.locale,
      event: GradingGuestMailer.mailEvent(event, app.locale),
      rank: nameIn(app.rank, app.locale),
      confirmUrl: this.url(`/grading-guest/confirm?token=${encodeURIComponent(tokens.confirm)}`),
      manageUrl: this.manageUrl(tokens.manage),
    });
  }

  /**
   * The examiners' decision. The manage link in it is new: only its hash is
   * kept, so the guest's earlier link is replaced.
   */
  async sendDecision(
    app: GuestApplicationRow,
    event: EventRow,
    approved: boolean,
    manageToken: string,
  ): Promise<void> {
    if (!app.email) return;
    try {
      await this.email.sendGuestEnrolmentDecision({
        to: app.email,
        locale: app.locale,
        event: GradingGuestMailer.mailEvent(event, app.locale),
        rank: nameIn(app.rank, app.locale),
        approved,
        manageUrl: this.manageUrl(manageToken),
      });
    } catch (err) {
      this.logger.warn(`Guest decision mail not sent: ${String(err)}`);
    }
  }

  /**
   * Mails a guest their pass (decision 6: a pass reported or corrected to a
   * pass, or a fulfilled condition). Does nothing for a member's enrolment, an
   * erased address, or a result that is not a pass.
   */
  async sendResult(enrolmentId: string): Promise<void> {
    const app = await this.guests.findByEnrolment(enrolmentId);
    if (!app?.email) return;
    const enrolment = await this.events.findEnrolment(enrolmentId);
    const event = enrolment ? await this.events.findEvent(enrolment.eventId) : null;
    if (!enrolment || !event || enrolment.withdrawnAt || enrolment.userId) return;
    const conditions = await this.events.conditionsForEnrolments([enrolmentId]);
    const passed =
      enrolment.result === 'pass' ||
      (enrolment.result === 'conditional_pass' &&
        conditions.get(enrolmentId)?.status === 'fulfilled');
    if (!passed) return;
    const rankId = enrolment.twoStepRankId ?? enrolment.rankId;
    const rank = (await this.ranks.list()).find((r) => r.id === rankId);
    try {
      await this.email.sendGuestGradingResult({
        to: app.email,
        locale: app.locale,
        event: GradingGuestMailer.mailEvent(event, app.locale),
        rank: rank ? nameIn(rank, app.locale) : nameIn(app.rank, app.locale),
        score: enrolment.score,
        corrected: app.resultMailedAt !== null,
        registerUrl: this.url('/register'),
      });
      await this.guests.update(app.id, { resultMailedAt: new Date(), resultMailFailed: false });
    } catch (err) {
      this.logger.warn(`Guest result mail not sent: ${String(err)}`);
      await this.guests.update(app.id, { resultMailFailed: true });
    }
  }
}
