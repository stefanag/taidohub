import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  type GradingConditionListItem,
  type GradingEventDetail,
  ListGradingConditionsQuerySchema,
  type ListGradingConditionsQuery,
  ResolveGradingConditionSchema,
  type ResolveGradingConditionInput,
} from '@repo/contracts/grading-events';
import { ZodValidationPipe } from 'nestjs-zod';

import { CheckAbility } from '../../infrastructure/ability/check-ability.decorator.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { CurrentUser } from '../../infrastructure/auth/current-user.decorator.js';
import { RequireFeatureFlag } from '../feature-flags/require-feature-flag.decorator.js';

import { GradingEventsService } from './grading-events.service.js';

/**
 * Conditions of conditional passes, behind the `grading-events` flag. Any
 * signed-in user passes the CASL gate; the list holds only the caller's own
 * rows, and the service checks who may resolve a condition (its responsible
 * examiner, or another examiner of the grading whose cap reaches the rank).
 */
@ApiTags('grading-events')
@ApiCookieAuth('session')
@Controller('grading-conditions')
export class GradingConditionsController {
  constructor(private readonly service: GradingEventsService) {}

  @Get()
  @RequireFeatureFlag('grading-events')
  @CheckAbility('read', 'GradingCondition')
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(ListGradingConditionsQuerySchema))
    query: ListGradingConditionsQuery,
  ): Promise<GradingConditionListItem[]> {
    return this.service.listConditions(user, query);
  }

  @Post(':id/resolve')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('update', 'GradingCondition')
  @HttpCode(HttpStatus.OK)
  resolve(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(ResolveGradingConditionSchema)) input: ResolveGradingConditionInput,
  ): Promise<GradingEventDetail> {
    return this.service.resolveCondition(user, id, input);
  }
}
