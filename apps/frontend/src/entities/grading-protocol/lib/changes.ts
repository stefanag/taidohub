import {
  type GradingProtocol,
  type GradingProtocolsResponse,
  type UpdateGradingProtocolInput,
} from '@repo/contracts/grading-protocols';
import { type QueryClient } from '@tanstack/react-query';

import * as api from '../api/grading-protocols.api.js';

import { recordRejected } from './rejected.js';

import { HttpError } from '@/shared/api';
import { isUnreachable } from '@/shared/lib/offline';

/**
 * The changes an examiner makes to their protocol (offline plan, stage 3):
 * a mark or clear of a check point, and a text or written-score change.
 * Each is a mutation whose variables say everything needed to send it, so
 * a change written to the device can be sent after the app restarts.
 * Changes to one protocol are sent one at a time, in order (a mutation
 * scope per protocol). While the server cannot be reached a change waits;
 * one the server refuses is kept as rejected (`rejected.ts`), never dropped.
 *
 * `changeId` names one change made by the examiner, also when it is sent
 * again after a restart, so its refusal is kept once. Changes written to the
 * device by an earlier version have none.
 */
export type ProtocolChange = { changeId?: string } & (
  | {
      kind: 'mark';
      eventId: string;
      enrolmentId: string;
      protocolId: string;
      checkpointKey: string;
      points: number;
      /** Another examiner's protocol the head examiner takes the mark over from. */
      copiedFrom?: string;
    }
  | {
      kind: 'update';
      eventId: string;
      enrolmentId: string;
      protocolId: string;
      input: UpdateGradingProtocolInput;
    }
);

/** A new change's id, unique on the device. */
export function newChangeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export const protocolChangeKeys = {
  all: ['grading-protocol-changes'] as const,
  forProtocol: (protocolId: string) => ['grading-protocol-changes', protocolId] as const,
  ofKind: (protocolId: string, kind: ProtocolChange['kind']) =>
    ['grading-protocol-changes', protocolId, kind] as const,
};

export const protocolsKey = (enrolmentId: string) => ['grading-protocols', enrolmentId] as const;

/** Changes to one protocol are sent one after another. */
export const protocolScope = (protocolId: string) => ({ id: `grading-protocol-${protocolId}` });

async function send(change: ProtocolChange): Promise<GradingProtocol | null> {
  if (change.kind === 'update') return api.updateGradingProtocol(change.protocolId, change.input);
  if (change.points > 0) {
    await api.markCheckpoint(
      change.protocolId,
      change.checkpointKey,
      change.points,
      change.copiedFrom,
    );
  } else {
    await api.clearCheckpoint(change.protocolId, change.checkpointKey);
  }
  return null;
}

/** Replace one protocol in the cached response. */
export function patchProtocol(
  data: GradingProtocolsResponse | undefined,
  protocolId: string,
  change: (p: GradingProtocol) => GradingProtocol,
): GradingProtocolsResponse | undefined {
  if (!data) return data;
  return { ...data, protocols: data.protocols.map((p) => (p.id === protocolId ? change(p) : p)) };
}

const text = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
};

/** The change as the protocol will look once the server has it. */
export function applyChange(protocol: GradingProtocol, change: ProtocolChange): GradingProtocol {
  if (change.kind === 'mark') {
    const marks = protocol.marks.filter((m) => m.checkpointKey !== change.checkpointKey);
    return {
      ...protocol,
      marks:
        change.points > 0
          ? [
              ...marks,
              {
                checkpointKey: change.checkpointKey,
                points: change.points,
                copiedFromProtocolId: change.copiedFrom ?? null,
              },
            ]
          : marks,
    };
  }
  const { input } = change;
  const next = { ...protocol };
  if (input.notes) {
    const notes = { ...protocol.notes };
    for (const [key, value] of Object.entries(input.notes)) {
      const note = text(value);
      if (note === null) delete notes[key];
      else notes[key] = note;
    }
    next.notes = notes;
  }
  if (input.goodPoints !== undefined) next.goodPoints = text(input.goodPoints);
  if (input.badPoints !== undefined) next.badPoints = text(input.badPoints);
  if (input.generalComment !== undefined) next.generalComment = text(input.generalComment);
  if (input.writtenScore !== undefined) next.writtenScore = input.writtenScore;
  return next;
}

/**
 * How the app's query client sends protocol changes, also those restored
 * from the device after a restart. Call once, where the client is made.
 */
export function registerProtocolChanges(client: QueryClient): void {
  client.setMutationDefaults(protocolChangeKeys.all, {
    mutationFn: (change: ProtocolChange) => send(change),
    // Keep trying while the server cannot be reached, fails (5xx: an
    // examiner's offline marks must not be lost to a server error) or asks
    // to slow down; a refusal is final at once; anything else gets a few tries.
    retry: (failures, error) => {
      if (isUnreachable(error)) return true;
      if (error instanceof HttpError) return error.status === 429 || error.status >= 500;
      return failures < 3;
    },
    retryDelay: (failures) => Math.min(1000 * 2 ** failures, 30_000),
    onMutate: (change: ProtocolChange) => {
      client.setQueryData<GradingProtocolsResponse>(protocolsKey(change.enrolmentId), (data) =>
        patchProtocol(data, change.protocolId, (p) => applyChange(p, change)),
      );
    },
    onError: (error: unknown, change: ProtocolChange) => {
      recordRejected(change, error instanceof HttpError ? error : null);
    },
    onSettled: (_data: unknown, _error: unknown, change: ProtocolChange) => {
      // Once the protocol has nothing more to send, show what the server has.
      const waiting = client.isMutating({
        mutationKey: protocolChangeKeys.forProtocol(change.protocolId),
      });
      if (waiting <= 1) {
        void client.invalidateQueries({ queryKey: protocolsKey(change.enrolmentId) });
      }
    },
  });
}

/**
 * After the app restarts, shows the changes still waiting on top of the
 * protocols restored from the device, in case the last write of the
 * protocols did not happen before the app closed.
 */
export function reapplyWaitingChanges(client: QueryClient): void {
  for (const mutation of client.getMutationCache().getAll()) {
    if (mutation.options.mutationKey?.[0] !== protocolChangeKeys.all[0]) continue;
    if (mutation.state.status !== 'pending') continue;
    const change = mutation.state.variables as ProtocolChange | undefined;
    if (!change) continue;
    client.setQueryData<GradingProtocolsResponse>(protocolsKey(change.enrolmentId), (data) =>
      patchProtocol(data, change.protocolId, (p) => applyChange(p, change)),
    );
  }
}
