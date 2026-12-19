import { HealthResponseSchema } from '@repo/contracts/health';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { HealthRepository } from './health.repository.js';

const BUILD_ENV = ['APP_COMMIT', 'APP_COMMIT_DATE', 'APP_ENVIRONMENT', 'APP_DEPLOYED_AT'] as const;

/** The service as loaded with these build variables (they are read once, at load). */
async function serviceWith(
  env: Partial<Record<(typeof BUILD_ENV)[number], string>>,
  databaseOk = true,
) {
  vi.resetModules();
  for (const key of BUILD_ENV) vi.stubEnv(key, env[key] ?? '');
  const { HealthService } = await import('./health.service.js');
  const repo = { ping: vi.fn().mockResolvedValue(databaseOk) } as unknown as HealthRepository;
  return new HealthService(repo);
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('HealthService', () => {
  it('is ok with a database that answers, and a dev build without a commit', async () => {
    const result = await (await serviceWith({})).check();
    expect(HealthResponseSchema.parse(result)).toEqual(result);
    expect(result).toMatchObject({
      status: 'ok',
      database: 'ok',
      version: 'dev',
      commit: null,
      environment: 'dev',
    });
    expect(typeof result.uptime).toBe('number');
  });

  it('is an error when the database does not answer', async () => {
    const result = await (await serviceWith({}, false)).check();
    expect(result).toMatchObject({ status: 'error', database: 'unavailable' });
  });

  it('says which deployed build runs', async () => {
    const result = await (
      await serviceWith({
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
