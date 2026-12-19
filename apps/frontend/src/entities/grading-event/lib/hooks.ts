import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import * as api from '../api/grading-events.api.js';
import * as guest from '../api/grading-guest.api.js';

export const gradingEventKeys = {
  all: ['grading-events'] as const,
  list: (when: 'upcoming' | 'past') => ['grading-events', 'list', when] as const,
  next: ['grading-events', 'next'] as const,
  one: (id: string) => ['grading-events', 'one', id] as const,
  organisers: ['grading-events', 'organisers'] as const,
  candidates: (id: string) => ['grading-events', 'candidates', id] as const,
  examinerCandidates: (id: string) => ['grading-events', 'examiner-candidates', id] as const,
  examinerFederations: ['grading-events', 'examiners', 'federations'] as const,
  examiners: (organisationId: string) =>
    ['grading-events', 'examiners', 'list', organisationId] as const,
  examinerPeople: (organisationId: string) =>
    ['grading-events', 'examiners', 'candidates', organisationId] as const,
  myAppointments: ['grading-events', 'examiners', 'mine'] as const,
  conditions: (scope: 'responsible' | 'own') => ['grading-events', 'conditions', scope] as const,
  reportOrganisations: ['grading-events', 'report', 'organisations'] as const,
  report: (f: api.GradingReportFilter) => ['grading-events', 'report', f] as const,
  guestApplications: (eventId: string) =>
    ['grading-events', 'guest-applications', eventId] as const,
  guestClaims: ['grading-events', 'guest-claims'] as const,
};

export function useGradingEventsQuery(when: 'upcoming' | 'past', options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: gradingEventKeys.list(when),
    queryFn: () => api.listGradingEvents(when),
    enabled: options?.enabled ?? true,
  });
}

export function useNextGradingEventQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: gradingEventKeys.next,
    queryFn: api.getNextGradingEvent,
    enabled: options?.enabled ?? true,
  });
}

export function useGradingEventQuery(id: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: gradingEventKeys.one(id),
    queryFn: () => api.getGradingEvent(id),
    enabled: options?.enabled ?? true,
  });
}

export function useGradingOrganisersQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: gradingEventKeys.organisers,
    queryFn: api.listGradingOrganisers,
    enabled: options?.enabled ?? true,
  });
}

export function useEnrolmentCandidatesQuery(eventId: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: gradingEventKeys.candidates(eventId),
    queryFn: () => api.listEnrolmentCandidates(eventId),
    enabled: options?.enabled ?? true,
  });
}

/** Wraps a grading-event write; every list, card and detail is refreshed after it. */
export function useEventExaminerCandidatesQuery(eventId: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: gradingEventKeys.examinerCandidates(eventId),
    queryFn: () => api.listEventExaminerCandidates(eventId),
    enabled: options?.enabled ?? true,
  });
}

export function useExaminerFederationsQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: gradingEventKeys.examinerFederations,
    queryFn: api.listExaminerFederations,
    enabled: options?.enabled ?? true,
  });
}

export function useGradingExaminersQuery(organisationId: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: gradingEventKeys.examiners(organisationId),
    queryFn: () => api.listGradingExaminers(organisationId),
    enabled: (options?.enabled ?? true) && organisationId !== '',
  });
}

export function useExaminerCandidatesQuery(
  organisationId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: gradingEventKeys.examinerPeople(organisationId),
    queryFn: () => api.listExaminerCandidates(organisationId),
    enabled: (options?.enabled ?? true) && organisationId !== '',
  });
}

export function useMyExaminerAppointmentsQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: gradingEventKeys.myAppointments,
    queryFn: api.listMyExaminerAppointments,
    enabled: options?.enabled ?? true,
  });
}

export function useGradingConditionsQuery(
  scope: 'responsible' | 'own',
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: gradingEventKeys.conditions(scope),
    queryFn: () => api.listGradingConditions(scope),
    enabled: options?.enabled ?? true,
  });
}

export function useGradingReportOrganisationsQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: gradingEventKeys.reportOrganisations,
    queryFn: api.listGradingReportOrganisations,
    enabled: options?.enabled ?? true,
  });
}

export function useGradingReportQuery(
  filter: api.GradingReportFilter,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: gradingEventKeys.report(filter),
    queryFn: () => api.listGradingReport(filter),
    enabled: (options?.enabled ?? true) && filter.organisationId !== '',
  });
}

export function useGradingEventMutation<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: gradingEventKeys.all });
    },
  });
}

/** The event's guest applications, for its examiners. */
export function useGuestApplicationsQuery(eventId: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: gradingEventKeys.guestApplications(eventId),
    queryFn: () => guest.listGuestApplications(eventId),
    enabled: options?.enabled ?? true,
  });
}

/** Guest gradings with the signed-in user's verified email, to attach to the account. */
export function useGuestGradingClaimsQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: gradingEventKeys.guestClaims,
    queryFn: guest.listGuestGradingClaims,
    enabled: options?.enabled ?? true,
  });
}
