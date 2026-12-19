import { STF_GRADING_THRESHOLDS } from '@repo/contracts/grading-checklists';
import { GradingEventSchema } from '@repo/contracts/grading-events';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/shared/api', async (orig) => {
  const actual = await orig<typeof import('@/shared/api')>();
  return { ...actual, httpClient: vi.fn() };
});

import {
  appointGradingExaminer,
  enrolInGradingEvent,
  getNextGradingEvent,
  listGradingEvents,
  listGradingExaminers,
  listGradingReport,
  reportGradingResult,
  setGradingEventExaminers,
  withdrawGradingEnrolment,
} from './grading-events.api.js';

import { httpClient } from '@/shared/api';

const mockedHttp = vi.mocked(httpClient);
const EVENT = GradingEventSchema.meta()!.example as Record<string, unknown>;
const ID = EVENT.id as string;
const RANK = (EVENT.ranks as { id: string }[])[0]!.id;
const DETAIL = {
  ...EVENT,
  enrolments: [],
  examiners: [],
  isExaminer: false,
  gradingThresholds: STF_GRADING_THRESHOLDS,
  guestLinkToken: null,
  pendingGuestApplications: null,
};
const APPOINTMENT = {
  id: '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d',
  organisation: EVENT.organisation,
  userId: 'u-2',
  name: 'Kenji Sato',
  email: 'kenji@example.com',
  maxRank: (EVENT.ranks as unknown[])[0],
  appointedAt: '2026-12-08T10:00:00.000Z',
  appointedByName: null,
};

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
    mockedHttp.mockResolvedValueOnce(DETAIL);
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

  it('sets the examiners and reports a result, parsing the updated event', async () => {
    mockedHttp.mockResolvedValueOnce(DETAIL);
    await setGradingEventExaminers({
      eventId: ID,
      input: { examiners: [{ userId: 'u-2', isHead: true }] },
    });
    expect(mockedHttp).toHaveBeenCalledWith(`/api/grading-events/${ID}/examiners`, {
      method: 'PUT',
      body: { examiners: [{ userId: 'u-2', isHead: true }] },
    });
    mockedHttp.mockResolvedValueOnce(DETAIL);
    expect((await reportGradingResult({ enrolmentId: 'e1', input: { result: 'pass' } })).id).toBe(
      ID,
    );
    expect(mockedHttp).toHaveBeenCalledWith('/api/grading-enrolments/e1/result', {
      method: 'PUT',
      body: { result: 'pass' },
    });
  });

  it('reads and extends a federation’s examiner register', async () => {
    mockedHttp.mockResolvedValueOnce([APPOINTMENT]);
    expect(await listGradingExaminers('org-1')).toEqual([APPOINTMENT]);
    expect(mockedHttp).toHaveBeenCalledWith('/api/grading-examiners?organisationId=org-1');
    mockedHttp.mockResolvedValueOnce(APPOINTMENT);
    const input = { organisationId: ID, userId: 'u-2', maxRankId: RANK };
    expect(await appointGradingExaminer(input)).toEqual(APPOINTMENT);
    expect(mockedHttp).toHaveBeenCalledWith('/api/grading-examiners', {
      method: 'POST',
      body: input,
    });
  });

  it('reads the federation report for an organisation and period', async () => {
    mockedHttp.mockResolvedValueOnce([]);
    await listGradingReport({
      organisationId: 'org-1',
      from: '2027-01-01',
      to: '2027-12-31',
      includeDescendants: true,
    });
    expect(mockedHttp).toHaveBeenCalledWith(
      '/api/grading-results?organisationId=org-1&from=2027-01-01&to=2027-12-31&includeDescendants=true',
    );
  });
});
