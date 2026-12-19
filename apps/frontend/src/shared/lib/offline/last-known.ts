/**
 * What the installed app remembers so it can start without a network
 * (docs/superpowers/plans/2026-12-13-installable-app-and-offline-protocols.md,
 * stage 2): the last feature-flag map and the signed-in user.
 *
 * Kept in localStorage on the examiner's own device. The session is stored
 * without its token: the HTTP-only cookie stays the only credential, and every
 * change still goes through the server, which checks it. An impersonated
 * session is never remembered. Sign-out forgets the session.
 */

const FLAGS_KEY = 'taidohub.offline.flags';
const SESSION_KEY = 'taidohub.offline.session';

/** The part of a better-auth session the app needs offline. */
export interface LastKnownSession {
  user: Record<string, unknown> & { id: string };
  session: { userId: string; expiresAt: string };
}

function read(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or unavailable: the app just won't start offline */
  }
}

export function rememberFlags(flags: Record<string, boolean>): void {
  write(FLAGS_KEY, flags);
}

export function lastKnownFlags(): Record<string, boolean> | null {
  const value = read(FLAGS_KEY);
  return typeof value === 'object' && value !== null ? (value as Record<string, boolean>) : null;
}

interface SessionLike {
  user: { id: string } & Record<string, unknown>;
  session: { userId: string; expiresAt: string | Date; impersonatedBy?: string | null };
}

/** Remember a session the server just confirmed; forget it while impersonating. */
export function rememberSession(data: SessionLike): void {
  if (data.session.impersonatedBy) {
    write(SESSION_KEY, null);
    return;
  }
  const expiresAt =
    data.session.expiresAt instanceof Date
      ? data.session.expiresAt.toISOString()
      : data.session.expiresAt;
  const value: LastKnownSession = {
    user: data.user,
    session: { userId: data.session.userId, expiresAt },
  };
  write(SESSION_KEY, value);
}

/** The remembered session, unless it has expired. */
export function lastKnownSession(now: Date = new Date()): LastKnownSession | null {
  const value = read(SESSION_KEY) as LastKnownSession | null;
  if (!value?.user?.id || typeof value.session?.expiresAt !== 'string') return null;
  if (new Date(value.session.expiresAt).getTime() <= now.getTime()) return null;
  return value;
}

export function forgetSession(): void {
  write(SESSION_KEY, null);
}

/**
 * Statuses that mean the backend itself did not answer: Caddy's answer while
 * the app is down or restarting (502, 503) or too slow (504).
 */
const GATEWAY_STATUSES = new Set([502, 503, 504]);

/**
 * Whether a failed request means the server could not be reached: no
 * network, a fetch that threw, or a gateway error while the backend is down.
 * A 500 is an answer from the backend (it is up, but something failed), so
 * it is not "offline": treating it as such once kept users on "Offline"
 * with no way to sign in while staging's database could not write.
 */
export function isUnreachable(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (error instanceof TypeError) return true;
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' && (status === 0 || GATEWAY_STATUSES.has(status));
}
