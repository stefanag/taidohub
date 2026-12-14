import { describe, expect, it, vi, afterEach } from 'vitest';

// better-auth's React client is a Proxy — `vi.spyOn(authClient, 'getSession')`
// fails with "property not defined". Replace the whole `authClient` with a
// plain stub via module-mock so we can drive `getSession` from each test.
// The mock targets the feature barrel so the route under test (which
// imports via the same barrel) gets the patched value.
vi.mock('@/features/auth-by-email', async (orig) => {
  const actual = await orig<typeof import('@/features/auth-by-email')>();
  return {
    ...actual,
    authClient: {
      ...actual.authClient,
      getSession: vi.fn(),
    },
  };
});

import { authClient } from '@/features/auth-by-email';
import { lastKnownSession, rememberSession } from '@/shared/lib/offline';

type GetSessionMock = ReturnType<typeof vi.fn>;

describe('_app route beforeLoad', () => {
  afterEach(() => {
    (authClient.getSession as GetSessionMock).mockReset();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  const remembered = {
    user: { id: 'u1', email: 'a@b' },
    session: { userId: 'u1', expiresAt: '2099-01-01T00:00:00.000Z' },
  };

  async function runBeforeLoad() {
    const { appLayoutRoute } = await import('./_app.js');
    const beforeLoad = appLayoutRoute.options.beforeLoad as () => Promise<unknown>;
    return beforeLoad();
  }

  it('throws a redirect to /login when there is no session', async () => {
    (authClient.getSession as GetSessionMock).mockResolvedValue({
      data: null,
      error: null,
    });

    const { appLayoutRoute } = await import('./_app.js');
    const beforeLoad = appLayoutRoute.options.beforeLoad as () => Promise<void>;

    await expect(beforeLoad()).rejects.toMatchObject({
      options: { to: '/login' },
    });
  });

  it('resolves when a session exists, and remembers it without its token', async () => {
    (authClient.getSession as GetSessionMock).mockResolvedValue({
      data: {
        user: { id: 'u1', email: 'a@b' },
        session: { id: 's1', token: 't', userId: 'u1', expiresAt: '2099-01-01T00:00:00.000Z' },
      },
      error: null,
    });

    await expect(runBeforeLoad()).resolves.toEqual({ serverUnreachable: false });
    expect(lastKnownSession()).toEqual(remembered);
  });

  it('opens with the remembered session when the server cannot be reached', async () => {
    rememberSession(remembered);
    (authClient.getSession as GetSessionMock).mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(runBeforeLoad()).resolves.toEqual({ serverUnreachable: true });
  });

  it('treats a gateway error as unreachable too', async () => {
    rememberSession(remembered);
    (authClient.getSession as GetSessionMock).mockResolvedValue({
      data: null,
      error: { status: 502 },
    });

    await expect(runBeforeLoad()).resolves.toEqual({ serverUnreachable: true });
  });

  it('sends to /login when the server cannot be reached and nothing is remembered', async () => {
    (authClient.getSession as GetSessionMock).mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(runBeforeLoad()).rejects.toMatchObject({ options: { to: '/login' } });
  });

  it('forgets the remembered session when the server says there is none', async () => {
    rememberSession(remembered);
    (authClient.getSession as GetSessionMock).mockResolvedValue({ data: null, error: null });

    await expect(runBeforeLoad()).rejects.toMatchObject({ options: { to: '/login' } });
    expect(lastKnownSession()).toBeNull();
  });
});
