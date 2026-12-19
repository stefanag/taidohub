/**
 * Email infrastructure types. The `EmailService` interface is the single
 * abstraction the rest of the app depends on; v1 ships `ConsoleEmailService`
 * behind it. A real provider (Resend / SMTP / Postmark) is a follow-up class
 * implementing the same interface — see spec §6.3.
 */

/** Locales the templates render copy for. Anything else falls back to `en`. */
export type EmailLocale = 'en' | 'sv' | 'fi';

export interface SendInviteArgs {
  to: string;
  /** Recipient's preferred locale; unknown values fall back to `en`. */
  locale: string;
  /** Absolute URL to the public set-password page, token included. */
  setPasswordUrl: string;
  /** Display name of the sysadmin who issued the invite, or null. */
  inviterName: string | null;
}

export interface SendPasswordResetArgs {
  to: string;
  locale: string;
  /** Absolute URL the user opens to choose a new password. */
  resetUrl: string;
}

export interface SendAdminPasswordResetArgs {
  to: string;
  locale: string;
  resetUrl: string;
  /** Display name of the sysadmin who triggered the reset, or null. */
  adminName: string | null;
}

export interface SendEmailVerificationArgs {
  to: string;
  locale: string;
  /** Absolute URL that confirms the address (better-auth's verify-email route). */
  verifyUrl: string;
}

/** The grading a guest mail is about (plan 2026-12-19-guest-grading-enrolment). */
export interface GuestGradingMailEvent {
  title: string | null;
  /** `YYYY-MM-DD`. */
  date: string;
  location: string | null;
  /** The organiser's name, in the recipient's language. */
  organiser: string;
}

export interface SendGuestEnrolmentConfirmArgs {
  to: string;
  locale: string;
  event: GuestGradingMailEvent;
  /** The rank applied for, in the recipient's language. */
  rank: string;
  /** Absolute URL that confirms the address. */
  confirmUrl: string;
  /** Absolute URL where the guest sees and can withdraw the application. */
  manageUrl: string;
}

export interface SendGuestEnrolmentDecisionArgs {
  to: string;
  locale: string;
  event: GuestGradingMailEvent;
  rank: string;
  approved: boolean;
  manageUrl: string;
}

export interface SendGuestGradingResultArgs {
  to: string;
  locale: string;
  event: GuestGradingMailEvent;
  /** The rank passed to (the higher one after a two-step pass), in the recipient's language. */
  rank: string;
  score: number | null;
  /** The result was corrected after an earlier mail. */
  corrected: boolean;
  /** Absolute URL where the guest can create an account and attach the grading. */
  registerUrl: string;
}

/** The abstraction the app depends on. v1 impl: `ConsoleEmailService`. */
export interface EmailService {
  sendInvite(args: SendInviteArgs): Promise<void>;
  sendPasswordReset(args: SendPasswordResetArgs): Promise<void>;
  sendAdminPasswordReset(args: SendAdminPasswordResetArgs): Promise<void>;
  sendEmailVerification(args: SendEmailVerificationArgs): Promise<void>;
  sendGuestEnrolmentConfirm(args: SendGuestEnrolmentConfirmArgs): Promise<void>;
  sendGuestEnrolmentDecision(args: SendGuestEnrolmentDecisionArgs): Promise<void>;
  sendGuestGradingResult(args: SendGuestGradingResultArgs): Promise<void>;
}

/** DI token for injecting the `EmailService` implementation. */
export const EMAIL_SERVICE = Symbol('EMAIL_SERVICE');

/** A rendered plain-text email (subject + body). */
export interface RenderedEmail {
  subject: string;
  body: string;
}
