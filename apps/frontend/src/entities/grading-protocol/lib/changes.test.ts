import { type GradingProtocol } from '@repo/contracts/grading-protocols';
import { onlineManager, QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/shared/api', async (orig) => {
  const actual = await orig<typeof import('@/shared/api')>();
  return { ...actual, httpClient: vi.fn() };
});

import {
  applyChange,
  protocolChangeKeys,
  protocolScope,
  registerProtocolChanges,
  type ProtocolChange,
} from './changes.js';
import { forgetRejected, rejectedChanges } from './rejected.js';

import { httpClient, HttpError } from '@/shared/api';

const http = vi.mocked(httpClient);
const P = '22222222-2222-4222-8222-222222222222';

const protocol: GradingProtocol = {
  id: P,
  enrolmentId: 'n1',
  examinerUserId: 'me',
  examinerName: 'Me',
  isHead: false,
  marks: [{ checkpointKey: 'a', points: 1, copiedFromProtocolId: null }],
  score: { technical: 99, faults: 1, bySection: {} },
  notes: { kiso: 'old' },
  goodPoints: 'good',
  badPoints: null,
  generalComment: null,
  writtenScore: null,
  lockedAt: null,
  approvedAt: null,
  canEdit: true,
  updatedAt: '2027-03-14T10:00:00.000Z',
};

const base = { eventId: 'e1', enrolmentId: 'n1', protocolId: P };

describe('applyChange', () => {
  it('sets, raises and clears a mark', () => {
    const marked = applyChange(protocol, { kind: 'mark', ...base, checkpointKey: 'b', points: 2 });
    expect(marked.marks).toContainEqual({
      checkpointKey: 'b',
      points: 2,
      copiedFromProtocolId: null,
    });
    const cleared = applyChange(marked, { kind: 'mark', ...base, checkpointKey: 'a', points: 0 });
    expect(cleared.marks.map((m) => m.checkpointKey)).toEqual(['b']);
  });

  it('merges notes and trims texts as the server does', () => {
    const next = applyChange(protocol, {
      kind: 'update',
      ...base,
      input: { notes: { kiso: '  ', kihon: ' new ' }, goodPoints: ' ', writtenScore: 80 },
    });
    expect(next.notes).toEqual({ kihon: 'new' });
    expect(next.goodPoints).toBeNull();
    expect(next.writtenScore).toBe(80);
    expect(next.badPoints).toBeNull();
  });
});

describe('the change queue', () => {
  let client: QueryClient;
  const mark = (checkpointKey: string, points: number): ProtocolChange => ({
    kind: 'mark',
    ...base,
    checkpointKey,
    points,
  });
  const run = (change: ProtocolChange) =>
    client
      .getMutationCache()
      .build(client, {
        mutationKey: protocolChangeKeys.ofKind(P, change.kind),
        scope: protocolScope(P),
      })
      .execute(change)
      .catch(() => undefined);

  beforeEach(() => {
    client = new QueryClient();
    // Mounted, as in the app, so it resumes paused changes when back online.
    client.mount();
    registerProtocolChanges(client);
    client.setQueryData(['grading-protocols', 'n1'], {
      enrolmentId: 'n1',
      protocols: [protocol],
    });
    http.mockReset().mockResolvedValue({ technical: 98, faults: 2, bySection: {} });
  });

  afterEach(() => {
    client.unmount();
    onlineManager.setOnline(true);
    forgetRejected();
    localStorage.clear();
  });

  it('shows a change at once, waits offline, and sends the changes in order', async () => {
    onlineManager.setOnline(false);
    const first = run(mark('b', 1));
    const second = run(mark('b', 0));
    await vi.waitFor(() =>
      expect(client.isMutating({ mutationKey: protocolChangeKeys.forProtocol(P) })).toBe(2),
    );
    expect(http).not.toHaveBeenCalled();
    onlineManager.setOnline(true);
    await Promise.all([first, second]);
    const calls = http.mock.calls.map(([url, init]) => `${init?.method} ${url}`);
    expect(calls.slice(0, 2)).toEqual([
      `PUT /api/grading-protocols/${P}/marks/b`,
      `DELETE /api/grading-protocols/${P}/marks/b`,
    ]);
  });

  it('keeps a change the server refuses, with its error', async () => {
    http.mockRejectedValue(
      new HttpError(409, { code: 'GRADING_PROTOCOL_LOCKED', message: 'locked' }),
    );
    // Refused at once, without retrying.
    await run(mark('c', 1));
    expect(http.mock.calls.filter(([, init]) => init?.method === 'PUT')).toHaveLength(1);
    expect(rejectedChanges()).toHaveLength(1);
    expect(rejectedChanges()[0]).toMatchObject({
      change: { kind: 'mark', checkpointKey: 'c' },
      status: 409,
      error: { code: 'GRADING_PROTOCOL_LOCKED' },
    });
  });

  it('keeps trying while the server fails or cannot be reached, and gives up on a refusal', () => {
    const retry = client.getMutationDefaults(protocolChangeKeys.all).retry as (
      failures: number,
      error: unknown,
    ) => boolean;
    // A server error or a gateway error: an offline mark must not be lost.
    expect(retry(10, new HttpError(500, { code: 'INTERNAL_ERROR', message: 'boom' }))).toBe(true);
    expect(retry(10, new HttpError(502, { code: 'INTERNAL_ERROR', message: 'down' }))).toBe(true);
    expect(retry(10, new HttpError(429, { code: 'TOO_MANY_REQUESTS', message: 'slow' }))).toBe(
      true,
    );
    expect(retry(0, new HttpError(409, { code: 'GRADING_PROTOCOL_LOCKED', message: 'x' }))).toBe(
      false,
    );
    expect(retry(3, new Error('parse'))).toBe(false);
  });

  it('records a refusal once, when the same change is sent again after a restart', async () => {
    // The refusal is kept at once, but the change can still be written to the
    // device as waiting when the app closes right then; at the next start it
    // is sent again and refused again.
    http.mockRejectedValue(
      new HttpError(409, { code: 'GRADING_PROTOCOL_LOCKED', message: 'locked' }),
    );
    const change: ProtocolChange = { ...mark('c', 1), changeId: 'change-1' };
    await run(change);
    await run(change);
    expect(rejectedChanges()).toHaveLength(1);
  });

  it('records separate refusals of separate changes', async () => {
    http.mockRejectedValue(
      new HttpError(409, { code: 'GRADING_PROTOCOL_LOCKED', message: 'locked' }),
    );
    await run({ ...mark('c', 1), changeId: 'change-1' });
    await run({ ...mark('c', 1), changeId: 'change-2' });
    expect(rejectedChanges()).toHaveLength(2);
  });
});
