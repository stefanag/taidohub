import { Body, Controller, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  type GradingEventDetail,
  ReportGradingResultSchema,
  type ReportGradingResultInput,
} from '@repo/contracts/grading-events';
import { ZodValidationPipe } from 'nestjs-zod';

import { CheckAbility } from '../../infrastructure/ability/check-ability.decorator.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { CurrentUser } from '../../infrastructure/auth/current-user.decorator.js';
import { RequireFeatureFlag } from '../feature-flags/require-feature-flag.decorator.js';

import { GradingEventsService } from './grading-events.service.js';

/**
 * Reporting a grading result, behind the `grading-events` flag. Any signed-in
 * user passes the CASL gate; the service checks that they examine at the
 * event, are not the taidoka, and that their appointment reaches the rank.
 */
@ApiTags('grading-events')
@ApiCookieAuth('session')
@Controller('grading-enrolments')
export class GradingResultsController {
  constructor(private readonly service: GradingEventsService) {}

  @Put(':id/result')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('update', 'GradingEnrolment')
  report(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(ReportGradingResultSchema)) input: ReportGradingResultInput,
  ): Promise<GradingEventDetail> {
    return this.service.reportResult(user, id, input);
  }
}
