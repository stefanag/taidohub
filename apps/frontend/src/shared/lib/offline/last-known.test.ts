import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  forgetSession,
  isUnreachable,
  lastKnownFlags,
  lastKnownSession,
  rememberFlags,
  rememberSession,
} from './last-known.js';

const session = (overrides: Record<string, unknown> = {}) => ({
  user: { id: 'u1', name: 'Ada', email: 'ada@example.com' },
  session: {
    id: 's1',
    token: 'secret-token',
    userId: 'u1',
    expiresAt: '2099-01-01T00:00:00.000Z',
    ...overrides,
  },
});

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('last known session', () => {
  it('keeps the user and expiry, never the token', () => {
    rememberSession(session());
    expect(lastKnownSession()).toEqual({
      user: { id: 'u1', name: 'Ada', email: 'ada@example.com' },
      session: { userId: 'u1', expiresAt: '2099-01-01T00:00:00.000Z' },
    });
    expect(JSON.stringify(localStorage)).not.toContain('secret-token');
  });

  it('accepts a Date expiry', () => {
    rememberSession(session({ expiresAt: new Date('2099-01-01T00:00:00.000Z') }));
    expect(lastKnownSession()?.session.expiresAt).toBe('2099-01-01T00:00:00.000Z');
  });

  it('is not used once it has expired', () => {
    rememberSession(session({ expiresAt: '2026-01-01T00:00:00.000Z' }));
    expect(lastKnownSession(new Date('2026-06-01T00:00:00.000Z'))).toBeNull();
  });

  it('forgets the session while impersonating', () => {
    rememberSession(session());
    rememberSession(session({ impersonatedBy: 'admin' }));
    expect(lastKnownSession()).toBeNull();
  });

  it('is forgotten at sign-out', () => {
    rememberSession(session());
    forgetSession();
    expect(lastKnownSession()).toBeNull();
  });

  it('ignores what it cannot read', () => {
    localStorage.setItem('taidohub.offline.session', '{not json');
    expect(lastKnownSession()).toBeNull();
  });
});

describe('last known flags', () => {
  it('round-trips the map', () => {
    expect(lastKnownFlags()).toBeNull();
    rememberFlags({ help: true });
    expect(lastKnownFlags()).toEqual({ help: true });
  });
});

describe('isUnreachable', () => {
  it('is true offline, for a failed fetch and for a gateway error', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(isUnreachable(null)).toBe(true);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    expect(isUnreachable(new TypeError('Failed to fetch'))).toBe(true);
    expect(isUnreachable({ status: 502 })).toBe(true);
    expect(isUnreachable({ status: 503 })).toBe(true);
    expect(isUnreachable({ status: 504 })).toBe(true);
    expect(isUnreachable({ status: 0 })).toBe(true);
  });

  it('is false for an answer from the server', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    expect(isUnreachable({ status: 401 })).toBe(false);
    // The backend answered, but failed: an error, not "offline".
    expect(isUnreachable({ status: 500 })).toBe(false);
    expect(isUnreachable(new Error('boom'))).toBe(false);
  });
});
