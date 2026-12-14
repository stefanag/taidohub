import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/entities/grading-protocol', async (orig) => {
  const actual = await orig<typeof import('@/entities/grading-protocol')>();
  return { ...actual, getGradingProtocols: vi.fn(), startGradingProtocol: vi.fn() };
});

import { canPrepare, prepareGrading } from './prepare.js';

import { type GradingEventDetail } from '@/entities/grading-event';
import { getGradingProtocols, startGradingProtocol } from '@/entities/grading-protocol';
import { forgetKept, isKept, keptSet } from '@/shared/lib/offline';

const event = (over: Partial<GradingEventDetail> = {}) =>
  ({
    id: 'e1',
    date: '2027-03-14',
    isExaminer: true,
    enrolments: [
      { id: 'n1', userId: 'u1' },
      { id: 'n2', userId: 'u2' },
      { id: 'n3', userId: 'me' },
    ],
    ...over,
  }) as unknown as GradingEventDetail;

afterEach(() => {
  forgetKept();
  vi.mocked(getGradingProtocols).mockReset();
  vi.mocked(startGradingProtocol).mockReset();
});

describe('canPrepare', () => {
  it('is for an examiner, from the day before to the day after', () => {
    expect(canPrepare(event(), '2027-03-12')).toBe(false);
    expect(canPrepare(event(), '2027-03-13')).toBe(true);
    expect(canPrepare(event(), '2027-03-15')).toBe(true);
    expect(canPrepare(event(), '2027-03-16')).toBe(false);
    expect(canPrepare(event({ isExaminer: false }), '2027-03-14')).toBe(false);
  });
});

describe('prepareGrading', () => {
  it('fetches every protocol, starts the own ones not started, and keeps them', async () => {
    vi.mocked(getGradingProtocols).mockImplementation(
      async (id) =>
        ({
          enrolmentId: id,
          canRecord: true,
          protocols: id === 'n1' ? [{ examinerUserId: 'me' }] : [],
        }) as never,
    );
    vi.mocked(startGradingProtocol).mockImplementation(
      async (id) =>
        ({
          enrolmentId: id,
          canRecord: true,
          protocols: [{ examinerUserId: 'me' }],
        }) as never,
    );
    const client = new QueryClient();
    const progress: number[] = [];

    const failed = await prepareGrading(client, event({ date: '2099-01-01' }), 'me', (d) =>
      progress.push(d),
    );

    expect(failed).toBe(0);
    expect(progress).toEqual([0, 1, 2]);
    // Not the examiner's own enrolment; only the protocol not started yet.
    expect(getGradingProtocols).toHaveBeenCalledTimes(2);
    expect(startGradingProtocol).toHaveBeenCalledExactlyOnceWith('n2');
    expect(client.getQueryData(['grading-protocols', 'n2'])).toMatchObject({
      protocols: [{ examinerUserId: 'me' }],
    });
    expect(isKept(['grading-events', 'one', 'e1'])).toBe(true);
    expect(isKept(['grading-protocols', 'n3'])).toBe(false);
    expect(keptSet('grading-e1')).toMatchObject({ until: '2099-01-04' });
    expect(keptSet('grading-e1')?.preparedAt).not.toBeNull();
  });

  it('reports what failed and is not marked ready', async () => {
    vi.mocked(getGradingProtocols).mockRejectedValue(new Error('down'));
    const failed = await prepareGrading(
      new QueryClient(),
      event({ date: '2099-01-01' }),
      'me',
      () => {},
    );
    expect(failed).toBe(2);
    expect(keptSet('grading-e1')?.preparedAt).toBeNull();
  });
});
