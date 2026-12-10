import { GradingProtocolSchema, ProtocolScoreSchema } from '@repo/contracts/grading-protocols';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/shared/api', async (orig) => {
  const actual = await orig<typeof import('@/shared/api')>();
  return { ...actual, httpClient: vi.fn() };
});

import {
  approveGradingProtocol,
  clearCheckpoint,
  getGradingProtocols,
  lockGradingProtocol,
  markCheckpoint,
  setProtocolForm,
  startGradingProtocol,
  updateGradingProtocol,
} from './grading-protocols.api.js';

import { httpClient } from '@/shared/api';

const mockedHttp = vi.mocked(httpClient);
const PROTOCOL = GradingProtocolSchema.meta()!.example as Record<string, unknown>;
const SCORE = ProtocolScoreSchema.meta()!.example;
const ID = PROTOCOL.id as string;
const RANK = {
  id: '11111111-1111-4111-8111-111111111111',
  systemId: '22222222-2222-4222-8222-222222222222',
  level: 3,
  nameRomaji: 'Sankyu',
  nameEn: '3rd kyu',
  nameSv: '3:e kyu',
  nameFi: '3. kyu',
};
const RESPONSE = {
  enrolmentId: ID,
  eventId: ID,
  date: '2027-03-14',
  userName: 'Aiko',
  club: null,
  heldRank: null,
  rank: RANK,
  form: 'tai_in',
  formVersion: 'honin-2024.1',
  canRecord: true,
  canChangeForm: true,
  isHead: true,
  canApprove: true,
  approvedProtocolId: null,
  protocols: [PROTOCOL],
};

describe('grading protocols api', () => {
  it('reads, starts and sets the form of an enrolment’s protocols', async () => {
    mockedHttp.mockResolvedValue(RESPONSE);
    expect((await getGradingProtocols(ID)).protocols).toHaveLength(1);
    expect(mockedHttp).toHaveBeenLastCalledWith(`/api/grading-enrolments/${ID}/protocols`);
    await startGradingProtocol(ID);
    expect(mockedHttp).toHaveBeenLastCalledWith(`/api/grading-enrolments/${ID}/protocols`, {
      method: 'POST',
    });
    await setProtocolForm(ID, { form: 'sei' });
    expect(mockedHttp).toHaveBeenLastCalledWith(`/api/grading-enrolments/${ID}/protocol-form`, {
      method: 'PUT',
      body: { form: 'sei' },
    });
  });

  it('marks and clears check points, parsing the score', async () => {
    mockedHttp.mockResolvedValue(SCORE);
    expect(await markCheckpoint(ID, 'kiso.rei.shui', 1)).toEqual(SCORE);
    expect(mockedHttp).toHaveBeenLastCalledWith(
      `/api/grading-protocols/${ID}/marks/kiso.rei.shui`,
      { method: 'PUT', body: { points: 1 } },
    );
    await clearCheckpoint(ID, 'kiso.rei.shui');
    expect(mockedHttp).toHaveBeenLastCalledWith(
      `/api/grading-protocols/${ID}/marks/kiso.rei.shui`,
      { method: 'DELETE' },
    );
  });

  it('takes a mark over from another protocol, and approves', async () => {
    mockedHttp.mockResolvedValue(SCORE);
    await markCheckpoint(ID, 'kiso.rei.shui', 1, ID);
    expect(mockedHttp).toHaveBeenLastCalledWith(
      `/api/grading-protocols/${ID}/marks/kiso.rei.shui`,
      { method: 'PUT', body: { points: 1, copiedFrom: ID } },
    );
    mockedHttp.mockResolvedValue(RESPONSE);
    await approveGradingProtocol(ID);
    expect(mockedHttp).toHaveBeenLastCalledWith(`/api/grading-protocols/${ID}/approve`, {
      method: 'POST',
    });
  });

  it('updates and locks a protocol', async () => {
    mockedHttp.mockResolvedValue(PROTOCOL);
    await updateGradingProtocol(ID, { goodPoints: 'Kiai' });
    expect(mockedHttp).toHaveBeenLastCalledWith(`/api/grading-protocols/${ID}`, {
      method: 'PATCH',
      body: { goodPoints: 'Kiai' },
    });
    await lockGradingProtocol(ID);
    expect(mockedHttp).toHaveBeenLastCalledWith(`/api/grading-protocols/${ID}/lock`, {
      method: 'POST',
    });
  });
});
