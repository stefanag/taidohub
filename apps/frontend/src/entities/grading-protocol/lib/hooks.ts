import {
  type GradingProtocol,
  type GradingProtocolsResponse,
  type SetProtocolFormInput,
  type UpdateGradingProtocolInput,
} from '@repo/contracts/grading-protocols';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import * as api from '../api/grading-protocols.api.js';

export const gradingProtocolKeys = {
  forEnrolment: (enrolmentId: string) => ['grading-protocols', enrolmentId] as const,
  marks: (protocolId: string) => ['grading-protocol-marks', protocolId] as const,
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

/** Replace one protocol in the cached response. */
function patchProtocol(
  data: GradingProtocolsResponse | undefined,
  protocolId: string,
  change: (p: GradingProtocol) => GradingProtocol,
): GradingProtocolsResponse | undefined {
  if (!data) return data;
  return { ...data, protocols: data.protocols.map((p) => (p.id === protocolId ? change(p) : p)) };
}

/**
 * Marks or clears a check point. The change shows at once; requests for one
 * protocol run one after another, in order, and are retried a few times
 * before the protocol is reloaded from the server.
 */
export function useMarkCheckpoint(enrolmentId: string, protocolId: string) {
  const client = useQueryClient();
  const key = gradingProtocolKeys.forEnrolment(enrolmentId);
  return useMutation({
    mutationKey: gradingProtocolKeys.marks(protocolId),
    scope: { id: `grading-protocol-${protocolId}` },
    retry: 3,
    mutationFn: ({
      checkpointKey,
      points,
      copiedFrom,
    }: {
      checkpointKey: string;
      points: number;
      /** Another examiner's protocol the head examiner takes the mark over from. */
      copiedFrom?: string;
    }) =>
      points > 0
        ? api.markCheckpoint(protocolId, checkpointKey, points, copiedFrom)
        : api.clearCheckpoint(protocolId, checkpointKey),
    onMutate: ({ checkpointKey, points, copiedFrom }) => {
      client.setQueryData<GradingProtocolsResponse>(key, (data) =>
        patchProtocol(data, protocolId, (p) => {
          const marks = p.marks.filter((m) => m.checkpointKey !== checkpointKey);
          return {
            ...p,
            marks:
              points > 0
                ? [...marks, { checkpointKey, points, copiedFromProtocolId: copiedFrom ?? null }]
                : marks,
          };
        }),
      );
    },
    onError: () => client.invalidateQueries({ queryKey: key }),
  });
}

/** How many mark changes of the protocol are not saved yet. */
export function usePendingMarks(protocolId: string): number {
  return useIsMutating({ mutationKey: gradingProtocolKeys.marks(protocolId) });
}

export function useUpdateGradingProtocol(enrolmentId: string, protocolId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateGradingProtocolInput) => api.updateGradingProtocol(protocolId, input),
    onSuccess: (protocol) =>
      client.setQueryData<GradingProtocolsResponse>(
        gradingProtocolKeys.forEnrolment(enrolmentId),
        (data) => patchProtocol(data, protocolId, () => protocol),
      ),
  });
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
