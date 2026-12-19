import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiSecurity,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { HealthResponse } from '@repo/contracts/health';
import type { Response } from 'express';

import { Public } from '../../infrastructure/auth/public.decorator.js';

import { HealthResponseDto } from './health-response.dto.js';
import { HealthService } from './health.service.js';

/**
 * Health probe — intentionally `@Public()`. 200 when the server and its
 * database answer, 503 when the database does not: the Docker healthcheck,
 * the deploy's smoke test and the external monitor all notice a database
 * that is down or a full disk, not only a server that is gone. Also says
 * which build runs (shown in "About TaidoHub").
 */
@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Public()
  @ApiSecurity({})
  @ApiOperation({
    summary: 'Health probe: the server and its database, and the build that runs.',
    operationId: 'HealthController_check',
  })
  @ApiOkResponse({ description: 'The server and its database answer.', type: HealthResponseDto })
  @ApiServiceUnavailableResponse({
    description: 'The database does not answer (`status: error`).',
    type: HealthResponseDto,
  })
  @Get()
  async check(@Res({ passthrough: true }) res: Response): Promise<HealthResponse> {
    const result = await this.health.check();
    if (result.status !== 'ok') res.status(HttpStatus.SERVICE_UNAVAILABLE);
    return result;
  }
}
