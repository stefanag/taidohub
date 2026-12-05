/** Where the SPA is served. In CI: Caddy on :8080. */
export const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:5173';

/**
 * Where the API answers. Behind Caddy this is the same origin as the SPA; with
 * `pnpm dev` the frontend calls the backend directly on :3001.
 */
export const API_URL = process.env.E2E_API_URL ?? 'http://localhost:3001';

/** Set when the SPA is served through the production Caddyfile. */
export const BEHIND_CADDY = process.env.E2E_BEHIND_CADDY === 'true';

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set. See apps/web-e2e/README.md.`);
  }
  return value;
}

/** The seeded sysadmin (SYSADMIN_EMAIL / SYSADMIN_PASSWORD given to the seed). */
export const sysadmin = {
  get email(): string {
    return requireEnv('E2E_SYSADMIN_EMAIL');
  },
  get password(): string {
    return requireEnv('E2E_SYSADMIN_PASSWORD');
  },
};

/** Saved signed-in browser state per role, written by the setup project. */
export const storageState = {
  sysadmin: '.auth/sysadmin.json',
  orgadmin: '.auth/orgadmin.json',
  instructor: '.auth/instructor.json',
  student: '.auth/student.json',
  outsider: '.auth/outsider.json',
  linguist: '.auth/linguist.json',
} as const;

export type Role = keyof typeof storageState;
