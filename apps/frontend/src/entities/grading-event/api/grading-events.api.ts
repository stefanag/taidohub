import {
  GradingEnrolmentCandidateSchema,
  GradingEventDetailSchema,
  GradingEventOrganiserOptionSchema,
  GradingEventSchema,
  NextGradingEventResponseSchema,
  type CreateGradingEnrolmentInput,
  type GradingEnrolmentCandidate,
  type GradingEvent,
  type GradingEventDetail,
  type GradingEventOrganiserOption,
  type NextGradingEventResponse,
  type SaveGradingEventInput,
} from '@repo/contracts/grading-events';
import { GradingEventRoutes } from '@repo/contracts/routes';
import { z } from 'zod';

import { httpClient } from '@/shared/api';

export async function listGradingEvents(when: 'upcoming' | 'past'): Promise<GradingEvent[]> {
  return z
    .array(GradingEventSchema)
    .parse(await httpClient(`${GradingEventRoutes.list}?when=${when}`));
}

export async function getNextGradingEvent(): Promise<NextGradingEventResponse> {
  return NextGradingEventResponseSchema.parse(await httpClient(GradingEventRoutes.next));
}

export async function getGradingEvent(id: string): Promise<GradingEventDetail> {
  return GradingEventDetailSchema.parse(await httpClient(GradingEventRoutes.one(id)));
}

export async function listGradingOrganisers(): Promise<GradingEventOrganiserOption[]> {
  return z
    .array(GradingEventOrganiserOptionSchema)
    .parse(await httpClient(GradingEventRoutes.organisers));
}

export async function listEnrolmentCandidates(
  eventId: string,
): Promise<GradingEnrolmentCandidate[]> {
  return z
    .array(GradingEnrolmentCandidateSchema)
    .parse(await httpClient(GradingEventRoutes.candidates(eventId)));
}

export async function createGradingEvent(
  input: SaveGradingEventInput,
): Promise<GradingEventDetail> {
  return GradingEventDetailSchema.parse(
    await httpClient(GradingEventRoutes.list, { method: 'POST', body: input }),
  );
}

export async function updateGradingEvent(args: {
  id: string;
  input: SaveGradingEventInput;
}): Promise<GradingEventDetail> {
  return GradingEventDetailSchema.parse(
    await httpClient(GradingEventRoutes.one(args.id), { method: 'PUT', body: args.input }),
  );
}

export async function deleteGradingEvent(id: string): Promise<void> {
  await httpClient(GradingEventRoutes.one(id), { method: 'DELETE' });
}

export async function enrolInGradingEvent(args: {
  eventId: string;
  input: CreateGradingEnrolmentInput;
}): Promise<GradingEventDetail> {
  return GradingEventDetailSchema.parse(
    await httpClient(GradingEventRoutes.enrolments(args.eventId), {
      method: 'POST',
      body: args.input,
    }),
  );
}

export async function withdrawGradingEnrolment(args: {
  eventId: string;
  enrolmentId: string;
}): Promise<void> {
  await httpClient(GradingEventRoutes.enrolment(args.eventId, args.enrolmentId), {
    method: 'DELETE',
  });
}
