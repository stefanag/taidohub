import {
  type GradingProtocol,
  type GradingProtocolsResponse,
  type SetProtocolFormInput,
  type UpdateGradingProtocolInput,
} from '@repo/contracts/grading-protocols';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';

import * as api from '../api/grading-protocols.api.js';

import {
  patchProtocol,
  protocolChangeKeys,
  protocolScope,
  newChangeId,
  type ProtocolChange,
} from './changes.js';
import { removeRejected, type RejectedChange } from './rejected.js';

export const gradingProtocolKeys = {
  forEnrolment: (enrolmentId: string) => ['grading-protocols', enrolmentId] as const,
};

export function useGradingProtocolsQuery(enrolmentId: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: gradingProtocolKeys.forEnrolment(enrolmentId),
    queryFn: () => api.getGradingProtocols(enrolmentId),
    enabled: options?.enabled ?? true,
  });
}

/** A mutation whose answer is the enrolment's protocols again. */
function useProtocolsMutation<V>(
  enrolmentId: string,
  fn: (vars: V) => Promise<GradingProtocolsResponse>,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (data) => client.setQueryData(gradingProtocolKeys.forEnrolment(enrolmentId), data),
  });
}

export function useStartGradingProtocol(enrolmentId: string) {
  return useProtocolsMutation(enrolmentId, () => api.startGradingProtocol(enrolmentId));
}

export function useSetProtocolForm(enrolmentId: string) {
  return useProtocolsMutation(enrolmentId, (input: SetProtocolFormInput) =>
    api.setProtocolForm(enrolmentId, input),
  );
}

/**
 * Marks or clears a check point. The change shows at once; changes to one
 * protocol are sent one after another, in order, and wait while the server
 * cannot be reached (see `changes.ts`).
 */
export function useMarkCheckpoint(eventId: string, enrolmentId: string, protocolId: string) {
  const mutation = useMutation<
    GradingProtocol | null,
    unknown,
    Extract<ProtocolChange, { kind: 'mark' }>
  >({
    mutationKey: protocolChangeKeys.ofKind(protocolId, 'mark'),
    scope: protocolScope(protocolId),
  });
  const { mutate } = mutation;
  return {
    ...mutation,
    mutate: React.useCallback(
      (mark: { checkpointKey: string; points: number; copiedFrom?: string }) =>
        mutate({
          kind: 'mark',
          changeId: newChangeId(),
          eventId,
          enrolmentId,
          protocolId,
          ...mark,
        }),
      [mutate, eventId, enrolmentId, protocolId],
    ),
  };
}

/**
 * Changes the protocol's notes, texts or written score. Shown at once and
 * sent in order with the marks, like them.
 */
export function useUpdateGradingProtocol(eventId: string, enrolmentId: string, protocolId: string) {
  const mutation = useMutation<
    GradingProtocol | null,
    unknown,
    Extract<ProtocolChange, { kind: 'update' }>
  >({
    mutationKey: protocolChangeKeys.ofKind(protocolId, 'update'),
    scope: protocolScope(protocolId),
  });
  const { mutate } = mutation;
  return {
    ...mutation,
    mutate: React.useCallback(
      (input: UpdateGradingProtocolInput) =>
        mutate({
          kind: 'update',
          changeId: newChangeId(),
          eventId,
          enrolmentId,
          protocolId,
          input,
        }),
      [mutate, eventId, enrolmentId, protocolId],
    ),
  };
}

/** How many changes of the protocol are not saved on the server yet. */
export function usePendingChanges(protocolId: string): number {
  return useIsMutating({ mutationKey: protocolChangeKeys.forProtocol(protocolId) });
}

/** How many protocol changes, of any protocol, are not saved on the server yet. */
export function usePendingProtocolChanges(): number {
  return useIsMutating({ mutationKey: protocolChangeKeys.all });
}

/** Sends a rejected change again, after the others of its protocol. */
export function useResendRejected(): (rejected: RejectedChange) => void {
  const client = useQueryClient();
  return React.useCallback(
    (rejected: RejectedChange) => {
      removeRejected(rejected.id);
      const { change } = rejected;
      void client
        .getMutationCache()
        .build(client, {
          mutationKey: protocolChangeKeys.ofKind(change.protocolId, change.kind),
          scope: protocolScope(change.protocolId),
        })
        .execute(change)
        .catch(() => undefined);
    },
    [client],
  );
}

export function useLockGradingProtocol(enrolmentId: string, protocolId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.lockGradingProtocol(protocolId),
    onSuccess: (protocol) =>
      client.setQueryData<GradingProtocolsResponse>(
        gradingProtocolKeys.forEnrolment(enrolmentId),
        (data) => patchProtocol(data, protocolId, () => protocol),
      ),
  });
}

export function useApproveGradingProtocol(enrolmentId: string, protocolId: string) {
  return useProtocolsMutation(enrolmentId, () => api.approveGradingProtocol(protocolId));
}
