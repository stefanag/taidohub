import {
  GradingProtocolSchema,
  GradingProtocolsResponseSchema,
  ProtocolScoreSchema,
  type GradingProtocol,
  type GradingProtocolsResponse,
  type ProtocolScore,
  type SetProtocolFormInput,
  type UpdateGradingProtocolInput,
} from '@repo/contracts/grading-protocols';
import { GradingProtocolRoutes } from '@repo/contracts/routes';

import { httpClient } from '@/shared/api';

/** The enrolment's protocols the caller may see, with what they may do. */
export async function getGradingProtocols(enrolmentId: string): Promise<GradingProtocolsResponse> {
  return GradingProtocolsResponseSchema.parse(
    await httpClient(GradingProtocolRoutes.forEnrolment(enrolmentId)),
  );
}

/** Starts the caller's protocol of the enrolment (or returns it). */
export async function startGradingProtocol(enrolmentId: string): Promise<GradingProtocolsResponse> {
  return GradingProtocolsResponseSchema.parse(
    await httpClient(GradingProtocolRoutes.forEnrolment(enrolmentId), { method: 'POST' }),
  );
}

export async function setProtocolForm(
  enrolmentId: string,
  input: SetProtocolFormInput,
): Promise<GradingProtocolsResponse> {
  return GradingProtocolsResponseSchema.parse(
    await httpClient(GradingProtocolRoutes.form(enrolmentId), { method: 'PUT', body: input }),
  );
}

export async function markCheckpoint(
  protocolId: string,
  checkpointKey: string,
  points: number,
  copiedFrom?: string,
): Promise<ProtocolScore> {
  return ProtocolScoreSchema.parse(
    await httpClient(GradingProtocolRoutes.mark(protocolId, checkpointKey), {
      method: 'PUT',
      body: copiedFrom ? { points, copiedFrom } : { points },
    }),
  );
}

export async function clearCheckpoint(
  protocolId: string,
  checkpointKey: string,
): Promise<ProtocolScore> {
  return ProtocolScoreSchema.parse(
    await httpClient(GradingProtocolRoutes.mark(protocolId, checkpointKey), { method: 'DELETE' }),
  );
}

export async function updateGradingProtocol(
  protocolId: string,
  input: UpdateGradingProtocolInput,
): Promise<GradingProtocol> {
  return GradingProtocolSchema.parse(
    await httpClient(GradingProtocolRoutes.one(protocolId), { method: 'PATCH', body: input }),
  );
}

export async function lockGradingProtocol(protocolId: string): Promise<GradingProtocol> {
  return GradingProtocolSchema.parse(
    await httpClient(GradingProtocolRoutes.lock(protocolId), { method: 'POST' }),
  );
}

/** The head examiner approves their protocol as the basis for the result. */
export async function approveGradingProtocol(
  protocolId: string,
): Promise<GradingProtocolsResponse> {
  return GradingProtocolsResponseSchema.parse(
    await httpClient(GradingProtocolRoutes.approve(protocolId), { method: 'POST' }),
  );
}
