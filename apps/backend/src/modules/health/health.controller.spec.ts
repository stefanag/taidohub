import { HealthResponseSchema } from '@repo/contracts/health';
import { afterEach, describe, expect, it, vi } from 'vitest';

const BUILD_ENV = ['APP_COMMIT', 'APP_COMMIT_DATE', 'APP_ENVIRONMENT', 'APP_DEPLOYED_AT'] as const;

/** The controller as loaded with these build variables (they are read once, at load). */
async function controllerWith(env: Partial<Record<(typeof BUILD_ENV)[number], string>>) {
  vi.resetModules();
  for (const key of BUILD_ENV) vi.stubEnv(key, env[key] ?? '');
  const { HealthController } = await import('./health.controller.js');
  return new HealthController();
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('HealthController', () => {
  it('returns status ok with uptime, and a dev build without a commit', async () => {
    const result = (await controllerWith({})).check();
    expect(HealthResponseSchema.parse(result)).toEqual(result);
    expect(result.status).toBe('ok');
    expect(typeof result.uptime).toBe('number');
    expect(result).toMatchObject({ version: 'dev', commit: null, environment: 'dev' });
  });

  it('says which deployed build runs', async () => {
    const result = (
      await controllerWith({
        APP_COMMIT: '3f9a1c2e5b7d4a6c8e0f1a2b3c4d5e6f7a8b9c0d',
        APP_COMMIT_DATE: '2026-12-18',
        APP_ENVIRONMENT: 'staging',
        APP_DEPLOYED_AT: '2026-12-18T09:42:10Z',
      })
    ).check();
    expect(HealthResponseSchema.parse(result)).toEqual(result);
    expect(result).toMatchObject({
      version: '2026-12-18.3f9a1c2',
      commit: '3f9a1c2e5b7d4a6c8e0f1a2b3c4d5e6f7a8b9c0d',
      commitDate: '2026-12-18',
      environment: 'staging',
      deployedAt: '2026-12-18T09:42:10Z',
    });
  });
});
