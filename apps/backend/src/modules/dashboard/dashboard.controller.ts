import { Controller, Get } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';

import { ErrorEnvelopeDto } from '../../common/dto/error-envelope.dto.js';
import { ApiEndpoint } from '../../common/swagger/api-endpoint.decorator.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { CurrentUser } from '../../infrastructure/auth/current-user.decorator.js';

import { DashboardService } from './dashboard.service.js';
import { AttentionSummaryDto } from './dto/attention.dto.js';

import type { AttentionSummary } from '@repo/contracts/dashboard';

/**
 * The dashboard's own reads. Every signed-in user may ask; there is no
 * subject of its own to gate, as each count comes from the owning module's
 * service, scoped to what the caller may see (Hard Rule 2: those services
 * do the row checks).
 */
@ApiTags('dashboard')
@ApiCookieAuth('session')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('attention')
  @ApiEndpoint({
    summary: "What needs the caller's attention.",
    description:
      'Counts and links for the dashboard: join requests to decide, AI-proposed changes to approve, protocols to approve as head examiner, conditions to follow up and enrolments in the next grading. Only those with a count.',
    operationId: 'DashboardController_attention',
    ok: AttentionSummaryDto,
    errorType: ErrorEnvelopeDto,
    errors: ['401'],
  })
  attention(@CurrentUser() user: AuthenticatedUser): Promise<AttentionSummary> {
    return this.dashboard.attention(user);
  }
}
