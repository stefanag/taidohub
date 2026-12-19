import { Injectable } from '@nestjs/common';

import {
  type EmailService,
  type SendAdminPasswordResetArgs,
  type SendEmailVerificationArgs,
  type SendGuestEnrolmentConfirmArgs,
  type SendGuestEnrolmentDecisionArgs,
  type SendGuestGradingResultArgs,
  type SendInviteArgs,
  type SendPasswordResetArgs,
} from './email.types.js';
import { renderAdminPasswordResetEmail } from './templates/admin-password-reset.template.js';
import { renderEmailVerificationEmail } from './templates/email-verification.template.js';
import {
  renderGuestEnrolmentConfirmEmail,
  renderGuestEnrolmentDecisionEmail,
  renderGuestGradingResultEmail,
} from './templates/guest-grading.template.js';
import { renderInviteEmail } from './templates/invite.template.js';
import { renderPasswordResetEmail } from './templates/password-reset.template.js';

/**
 * v1 `EmailService` — renders each template and writes a single parseable
 * line plus the full subject/body to stdout. The parseable line lets
 * integration tests grep the set-password URL out of captured output
 * (see the invitation-flow e2e spec).
 */
@Injectable()
export class ConsoleEmailService implements EmailService {
  async sendInvite(args: SendInviteArgs): Promise<void> {
    const rendered = renderInviteEmail(args);
    console.info(`[email] invite to=${args.to} url=${args.setPasswordUrl}`);
    console.info(`[email] subject: ${rendered.subject}`);
    console.info(rendered.body);
  }

  async sendPasswordReset(args: SendPasswordResetArgs): Promise<void> {
    const rendered = renderPasswordResetEmail(args);
    console.info(`[email] password-reset to=${args.to} url=${args.resetUrl}`);
    console.info(`[email] subject: ${rendered.subject}`);
    console.info(rendered.body);
  }

  async sendAdminPasswordReset(args: SendAdminPasswordResetArgs): Promise<void> {
    const rendered = renderAdminPasswordResetEmail(args);
    console.info(`[email] admin-password-reset to=${args.to} url=${args.resetUrl}`);
    console.info(`[email] subject: ${rendered.subject}`);
    console.info(rendered.body);
  }

  async sendEmailVerification(args: SendEmailVerificationArgs): Promise<void> {
    const rendered = renderEmailVerificationEmail(args);
    console.info(`[email] email-verification to=${args.to} url=${args.verifyUrl}`);
    console.info(`[email] subject: ${rendered.subject}`);
    console.info(rendered.body);
  }

  async sendGuestEnrolmentConfirm(args: SendGuestEnrolmentConfirmArgs): Promise<void> {
    const rendered = renderGuestEnrolmentConfirmEmail(args);
    console.info(
      `[email] guest-enrolment-confirm to=${args.to} url=${args.confirmUrl} manage=${args.manageUrl}`,
    );
    console.info(`[email] subject: ${rendered.subject}`);
    console.info(rendered.body);
  }

  async sendGuestEnrolmentDecision(args: SendGuestEnrolmentDecisionArgs): Promise<void> {
    const rendered = renderGuestEnrolmentDecisionEmail(args);
    console.info(`[email] guest-enrolment-decision to=${args.to} approved=${args.approved}`);
    console.info(`[email] subject: ${rendered.subject}`);
    console.info(rendered.body);
  }

  async sendGuestGradingResult(args: SendGuestGradingResultArgs): Promise<void> {
    const rendered = renderGuestGradingResultEmail(args);
    console.info(`[email] guest-grading-result to=${args.to} rank=${args.rank}`);
    console.info(`[email] subject: ${rendered.subject}`);
    console.info(rendered.body);
  }
}
