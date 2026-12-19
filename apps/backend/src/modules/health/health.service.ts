import { Injectable } from '@nestjs/common';
import { buildInfoFrom, type BuildInfo, type HealthResponse } from '@repo/contracts/health';

import { HealthRepository } from './health.repository.js';

/**
 * Which build this server runs. The deploy bakes the commit and environment
 * into the image (`APP_COMMIT`, `APP_COMMIT_DATE`, `APP_ENVIRONMENT`, see
 * deploy/hetzner/Dockerfile) and `deploy.sh` sets `APP_DEPLOYED_AT`.
 * Without them it is a local `dev` build. Read once: they do not change
 * while the process runs.
 */
const BUILD: BuildInfo = buildInfoFrom({
  commit: process.env.APP_COMMIT,
  commitDate: process.env.APP_COMMIT_DATE,
  environment: process.env.APP_ENVIRONMENT,
  deployedAt: process.env.APP_DEPLOYED_AT,
});

@Injectable()
export class HealthService {
  constructor(private readonly repo: HealthRepository) {}

  /** The server's health: up, whether the database answers, and its build. */
  async check(): Promise<HealthResponse> {
    const databaseOk = await this.repo.ping();
    return {
      status: databaseOk ? 'ok' : 'error',
      database: databaseOk ? 'ok' : 'unavailable',
      uptime: process.uptime(),
      ...BUILD,
    };
  }
}
