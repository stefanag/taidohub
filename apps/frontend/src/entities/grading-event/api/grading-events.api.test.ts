import { GradingEventSchema } from '@repo/contracts/grading-events';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/shared/api', async (orig) => {
  const actual = await orig<typeof import('@/shared/api')>();
  return { ...actual, httpClient: vi.fn() };
});

import {
  enrolInGradingEvent,
  getNextGradingEvent,
  listGradingEvents,
  withdrawGradingEnrolment,
} from './grading-events.api.js';

import { httpClient } from '@/shared/api';

const mockedHttp = vi.mocked(httpClient);
const EVENT = GradingEventSchema.meta()!.example as Record<string, unknown>;
const ID = EVENT.id as string;
const RANK = (EVENT.ranks as { id: string }[])[0]!.id;

describe('grading events api', () => {
  it('lists upcoming or past events', async () => {
    mockedHttp.mockResolvedValueOnce([EVENT]);
    expect(await listGradingEvents('past')).toEqual([EVENT]);
    expect(mockedHttp).toHaveBeenCalledWith('/api/grading-events?when=past');
  });

  it('reads the next event for the dashboard, which may be none', async () => {
    mockedHttp.mockResolvedValueOnce({ event: null });
    expect(await getNextGradingEvent()).toEqual({ event: null });
  });

  it('enrols yourself and parses the updated event', async () => {
    mockedHttp.mockResolvedValueOnce({ ...EVENT, enrolments: [] });
    const out = await enrolInGradingEvent({ eventId: ID, input: { rankId: RANK } });
    expect(out.id).toBe(ID);
    expect(mockedHttp).toHaveBeenCalledWith(`/api/grading-events/${ID}/enrolments`, {
      method: 'POST',
      body: { rankId: RANK },
    });
  });

  it('withdraws an enrolment', async () => {
    mockedHttp.mockResolvedValueOnce(undefined);
    await withdrawGradingEnrolment({ eventId: ID, enrolmentId: 'e1' });
    expect(mockedHttp).toHaveBeenCalledWith(`/api/grading-events/${ID}/enrolments/e1`, {
      method: 'DELETE',
    });
  });

  it('rejects a response that does not match the contract', async () => {
    mockedHttp.mockResolvedValueOnce([{ id: 'nope' }]);
    await expect(listGradingEvents('upcoming')).rejects.toThrow();
  });
});
