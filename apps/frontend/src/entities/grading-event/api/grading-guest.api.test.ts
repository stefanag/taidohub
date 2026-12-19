import { GradingGuestApplicationInputSchema } from '@repo/contracts/grading-events';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/shared/api', async (orig) => {
  const actual = await orig<typeof import('@/shared/api')>();
  return { ...actual, httpClient: vi.fn() };
});

import {
  applyAsGuest,
  claimGuestGrading,
  decideGuestApplication,
  getGuestForm,
  listGuestGradingClaims,
  setGuestLink,
  withdrawGuestApplication,
} from './grading-guest.api.js';

import { httpClient } from '@/shared/api';

const mockedHttp = vi.mocked(httpClient);
const EVENT_ID = 'c5a1d6f0-9f3a-4b2c-8d4e-6f7a8b9c0d1e';
const APP_ID = '7b6e1a52-4c3d-4f8e-9a1b-2c3d4e5f6a7b';
const RANK = {
  id: '1f2e3d4c-5b6a-4789-8a9b-0c1d2e3f4a5b',
  systemId: EVENT_ID,
  level: 2,
  nameRomaji: 'Ni-kyu',
  nameEn: '2nd kyu',
  nameSv: '2:a kyu',
  nameFi: '2. kyu',
};
const GUEST_EVENT = {
  id: EVENT_ID,
  title: null,
  date: '2027-03-14',
  startsAt: null,
  location: null,
  organiser: { nameEn: 'NF', nameSv: 'NF', nameFi: 'NF' },
};
const APPLICATION = {
  id: APP_ID,
  status: 'approved',
  firstName: 'Aiko',
  lastName: 'Tanaka',
  birthDate: '2010-05-17',
  sex: 'F',
  club: null,
  heldRank: null,
  rank: RANK,
  email: null,
  createdAt: '2027-03-01T10:00:00.000Z',
  confirmedAt: '2027-03-01T10:05:00.000Z',
  decidedAt: '2027-03-02T10:00:00.000Z',
  decidedByName: 'Examiner',
  enrolmentId: APP_ID,
  resultMailFailed: false,
};

describe('grading guest api', () => {
  it('reads the form in the given language and parses it', async () => {
    mockedHttp.mockResolvedValueOnce({
      event: GUEST_EVENT,
      ranks: [RANK],
      ladder: [RANK],
      clubs: [],
      enrolmentClosesOn: null,
      privacy: null,
    });
    const form = await getGuestForm('tok/en', 'sv');
    expect(mockedHttp).toHaveBeenCalledWith('/api/grading-guest/form/tok%2Fen', {
      query: { locale: 'sv' },
    });
    expect(form.ranks).toHaveLength(1);
  });

  it('applies, and refuses a response it does not expect', async () => {
    const input = GradingGuestApplicationInputSchema.meta()!.example as never;
    mockedHttp.mockResolvedValueOnce({ status: 'confirmation_sent' });
    await expect(applyAsGuest({ token: 't', input })).resolves.toEqual({
      status: 'confirmation_sent',
    });
    expect(mockedHttp).toHaveBeenLastCalledWith('/api/grading-guest/form/t', {
      method: 'POST',
      body: input,
    });
    mockedHttp.mockResolvedValueOnce({ status: 'other' });
    await expect(applyAsGuest({ token: 't', input })).rejects.toThrow();
  });

  it('withdraws by the manage link', async () => {
    mockedHttp.mockResolvedValueOnce({
      id: APP_ID,
      status: 'withdrawn',
      event: GUEST_EVENT,
      rank: RANK,
      firstName: 'Aiko',
      lastName: 'Tanaka',
      canWithdraw: false,
    });
    const view = await withdrawGuestApplication('m');
    expect(mockedHttp).toHaveBeenLastCalledWith('/api/grading-guest/manage/m', {
      method: 'DELETE',
    });
    expect(view.status).toBe('withdrawn');
  });

  it('turns the link on and off', async () => {
    mockedHttp.mockResolvedValueOnce({ token: 'abc' });
    expect(await setGuestLink({ eventId: EVENT_ID, on: true })).toEqual({ token: 'abc' });
    expect(mockedHttp).toHaveBeenLastCalledWith(`/api/grading-events/${EVENT_ID}/guest-link`, {
      method: 'PUT',
    });
    mockedHttp.mockResolvedValueOnce({ token: null });
    await setGuestLink({ eventId: EVENT_ID, on: false });
    expect(mockedHttp).toHaveBeenLastCalledWith(`/api/grading-events/${EVENT_ID}/guest-link`, {
      method: 'DELETE',
    });
  });

  it('decides an application', async () => {
    mockedHttp.mockResolvedValueOnce(APPLICATION);
    const app = await decideGuestApplication({
      eventId: EVENT_ID,
      applicationId: APP_ID,
      action: 'approve',
    });
    expect(mockedHttp).toHaveBeenLastCalledWith(
      `/api/grading-events/${EVENT_ID}/guest-applications/${APP_ID}/approve`,
      { method: 'POST' },
    );
    expect(app.status).toBe('approved');
  });

  it('lists and claims guest gradings', async () => {
    mockedHttp.mockResolvedValueOnce([
      { applicationId: APP_ID, event: GUEST_EVENT, rank: RANK, result: 'pass', passed: true },
    ]);
    expect(await listGuestGradingClaims()).toHaveLength(1);
    mockedHttp.mockResolvedValueOnce(undefined);
    await claimGuestGrading(APP_ID);
    expect(mockedHttp).toHaveBeenLastCalledWith(`/api/me/guest-gradings/${APP_ID}/claim`, {
      method: 'POST',
    });
  });
});
