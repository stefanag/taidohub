import {
  GradingConditionListItemSchema,
  GradingOrganisationSchema,
  GradingReportRowSchema,
  type GradingOrganisation,
  type GradingReportRow,
  GradingEnrolmentCandidateSchema,
  GradingEventDetailSchema,
  GradingEventExaminerCandidateSchema,
  GradingEventOrganiserOptionSchema,
  GradingEventSchema,
  GradingExaminerAppointmentSchema,
  GradingExaminerCandidateSchema,
  NextGradingEventResponseSchema,
  type AppointGradingExaminerInput,
  type CreateGradingEnrolmentInput,
  type GradingConditionListItem,
  type ResolveGradingConditionInput,
  type GradingEventExaminerCandidate,
  type GradingExaminerAppointment,
  type GradingExaminerCandidate,
  type ReportGradingResultInput,
  type SetGradingEventExaminersInput,
  type GradingEnrolmentCandidate,
  type GradingEvent,
  type GradingEventDetail,
  type GradingEventOrganiserOption,
  type NextGradingEventResponse,
  type SaveGradingEventInput,
} from '@repo/contracts/grading-events';
import {
  GradingConditionRoutes,
  GradingEventRoutes,
  GradingExaminerRoutes,
  GradingResultRoutes,
} from '@repo/contracts/routes';
import { z } from 'zod';

import { httpClient } from '@/shared/api';
import { env } from '@/shared/lib/env';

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

// ---------- examiners and results (phase 2) ----------

export async function listEventExaminerCandidates(
  eventId: string,
): Promise<GradingEventExaminerCandidate[]> {
  return z
    .array(GradingEventExaminerCandidateSchema)
    .parse(await httpClient(GradingEventRoutes.examinerCandidates(eventId)));
}

export async function setGradingEventExaminers(args: {
  eventId: string;
  input: SetGradingEventExaminersInput;
}): Promise<GradingEventDetail> {
  return GradingEventDetailSchema.parse(
    await httpClient(GradingEventRoutes.examiners(args.eventId), {
      method: 'PUT',
      body: args.input,
    }),
  );
}

export async function reportGradingResult(args: {
  enrolmentId: string;
  input: ReportGradingResultInput;
}): Promise<GradingEventDetail> {
  return GradingEventDetailSchema.parse(
    await httpClient(GradingEventRoutes.result(args.enrolmentId), {
      method: 'PUT',
      body: args.input,
    }),
  );
}

export async function listExaminerFederations(): Promise<GradingEventOrganiserOption[]> {
  return z
    .array(GradingEventOrganiserOptionSchema)
    .parse(await httpClient(GradingExaminerRoutes.federations));
}

export async function listGradingExaminers(
  organisationId: string,
): Promise<GradingExaminerAppointment[]> {
  return z
    .array(GradingExaminerAppointmentSchema)
    .parse(await httpClient(`${GradingExaminerRoutes.list}?organisationId=${organisationId}`));
}

export async function listExaminerCandidates(
  organisationId: string,
): Promise<GradingExaminerCandidate[]> {
  return z
    .array(GradingExaminerCandidateSchema)
    .parse(
      await httpClient(`${GradingExaminerRoutes.candidates}?organisationId=${organisationId}`),
    );
}

export async function listMyExaminerAppointments(): Promise<GradingExaminerAppointment[]> {
  return z
    .array(GradingExaminerAppointmentSchema)
    .parse(await httpClient(GradingExaminerRoutes.mine));
}

export async function appointGradingExaminer(
  input: AppointGradingExaminerInput,
): Promise<GradingExaminerAppointment> {
  return GradingExaminerAppointmentSchema.parse(
    await httpClient(GradingExaminerRoutes.list, { method: 'POST', body: input }),
  );
}

export async function revokeGradingExaminer(id: string): Promise<void> {
  await httpClient(GradingExaminerRoutes.one(id), { method: 'DELETE' });
}

// ---------- conditions (phase 3) ----------

export async function listGradingConditions(
  scope: 'responsible' | 'own',
): Promise<GradingConditionListItem[]> {
  return z
    .array(GradingConditionListItemSchema)
    .parse(await httpClient(`${GradingConditionRoutes.list}?scope=${scope}`));
}

export async function resolveGradingCondition(args: {
  conditionId: string;
  input: ResolveGradingConditionInput;
}): Promise<GradingEventDetail> {
  return GradingEventDetailSchema.parse(
    await httpClient(GradingConditionRoutes.resolve(args.conditionId), {
      method: 'POST',
      body: args.input,
    }),
  );
}

// ---------- federation report (phase 4) ----------

export interface GradingReportFilter {
  organisationId: string;
  from: string;
  to: string;
  includeDescendants: boolean;
}

function reportQuery(f: GradingReportFilter): string {
  return new URLSearchParams({
    organisationId: f.organisationId,
    from: f.from,
    to: f.to,
    includeDescendants: String(f.includeDescendants),
  }).toString();
}

export async function listGradingReportOrganisations(): Promise<GradingOrganisation[]> {
  return z
    .array(GradingOrganisationSchema)
    .parse(await httpClient(GradingResultRoutes.organisations));
}

export async function listGradingReport(filter: GradingReportFilter): Promise<GradingReportRow[]> {
  return z
    .array(GradingReportRowSchema)
    .parse(await httpClient(`${GradingResultRoutes.list}?${reportQuery(filter)}`));
}

/** Downloads the report as the federations' CSV file. */
export async function downloadGradingReportCsv(filter: GradingReportFilter): Promise<void> {
  const base = env.VITE_API_URL.replace(/\/+$/, '');
  const res = await fetch(`${base}${GradingResultRoutes.csv}?${reportQuery(filter)}`, {
    credentials: 'include',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = `grading-results-${filter.from}-${filter.to}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
