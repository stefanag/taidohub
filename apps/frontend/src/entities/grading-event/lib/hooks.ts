import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import * as api from '../api/grading-events.api.js';

export const gradingEventKeys = {
  all: ['grading-events'] as const,
  list: (when: 'upcoming' | 'past') => ['grading-events', 'list', when] as const,
  next: ['grading-events', 'next'] as const,
  one: (id: string) => ['grading-events', 'one', id] as const,
  organisers: ['grading-events', 'organisers'] as const,
  candidates: (id: string) => ['grading-events', 'candidates', id] as const,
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
export function useGradingEventMutation<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: gradingEventKeys.all });
    },
  });
}
