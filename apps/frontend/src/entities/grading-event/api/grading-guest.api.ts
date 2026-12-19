import {
  GradingGuestApplicationSchema,
  GradingGuestApplicationViewSchema,
  GradingGuestApplyResponseSchema,
  GradingGuestFormSchema,
  GradingGuestLinkSchema,
  GuestGradingClaimSchema,
  type GradingGuestApplication,
  type GradingGuestApplicationInput,
  type GradingGuestApplicationView,
  type GradingGuestApplyResponse,
  type GradingGuestForm,
  type GradingGuestLink,
  type GuestGradingClaim,
} from '@repo/contracts/grading-events';
import { GradingGuestRoutes } from '@repo/contracts/routes';
import { z } from 'zod';

import { httpClient } from '@/shared/api';

/**
 * Guest enrolment through a grading's shared link
 * (plan 2026-12-19-guest-grading-enrolment). The `grading-guest` calls need no
 * session: the token in the link is the authorisation.
 */

export async function getGuestForm(token: string, locale: string): Promise<GradingGuestForm> {
  return GradingGuestFormSchema.parse(
    await httpClient(GradingGuestRoutes.form(token), { query: { locale } }),
  );
}

export async function applyAsGuest(args: {
  token: string;
  input: GradingGuestApplicationInput;
}): Promise<GradingGuestApplyResponse> {
  return GradingGuestApplyResponseSchema.parse(
    await httpClient(GradingGuestRoutes.form(args.token), { method: 'POST', body: args.input }),
  );
}

export async function confirmGuestApplication(token: string): Promise<GradingGuestApplicationView> {
  return GradingGuestApplicationViewSchema.parse(
    await httpClient(GradingGuestRoutes.confirm, { method: 'POST', body: { token } }),
  );
}

export async function getGuestApplication(token: string): Promise<GradingGuestApplicationView> {
  return GradingGuestApplicationViewSchema.parse(
    await httpClient(GradingGuestRoutes.manage(token)),
  );
}

export async function withdrawGuestApplication(
  token: string,
): Promise<GradingGuestApplicationView> {
  return GradingGuestApplicationViewSchema.parse(
    await httpClient(GradingGuestRoutes.manage(token), { method: 'DELETE' }),
  );
}

/** Turns the event's guest link on (a new code each time) or off. */
export async function setGuestLink(args: {
  eventId: string;
  on: boolean;
}): Promise<GradingGuestLink> {
  return GradingGuestLinkSchema.parse(
    await httpClient(GradingGuestRoutes.link(args.eventId), { method: args.on ? 'PUT' : 'DELETE' }),
  );
}

export async function listGuestApplications(eventId: string): Promise<GradingGuestApplication[]> {
  return z
    .array(GradingGuestApplicationSchema)
    .parse(await httpClient(GradingGuestRoutes.applications(eventId)));
}

export async function decideGuestApplication(args: {
  eventId: string;
  applicationId: string;
  action: 'approve' | 'decline' | 'resend-result';
}): Promise<GradingGuestApplication> {
  return GradingGuestApplicationSchema.parse(
    await httpClient(GradingGuestRoutes.decide(args.eventId, args.applicationId, args.action), {
      method: 'POST',
    }),
  );
}

export async function listGuestGradingClaims(): Promise<GuestGradingClaim[]> {
  return z.array(GuestGradingClaimSchema).parse(await httpClient(GradingGuestRoutes.claims));
}

export async function claimGuestGrading(applicationId: string): Promise<void> {
  await httpClient(GradingGuestRoutes.claim(applicationId), { method: 'POST' });
}
