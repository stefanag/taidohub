import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { buildInfoFrom, type BuildInfo, type HealthResponse } from '@repo/contracts/health';

import { Public } from '../../infrastructure/auth/public.decorator.js';

import { HealthResponseDto } from './health-response.dto.js';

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

/**
 * Plain liveness/readiness probe — intentionally `@Public()`. Also says
 * which build runs: the web app shows it in "About TaidoHub", and the
 * deploy's smoke test checks it is the commit just deployed.
 */
@ApiTags('health')
@Controller('health')
export class HealthController {
  @Public()
  @ApiSecurity({})
  @ApiOperation({
    summary: 'Liveness/readiness probe, with the build that runs.',
    operationId: 'HealthController_check',
  })
  @ApiOkResponse({ description: 'The service is up.', type: HealthResponseDto })
  @Get()
  check(): HealthResponse {
    return { status: 'ok', uptime: process.uptime(), ...BUILD };
  }
}
