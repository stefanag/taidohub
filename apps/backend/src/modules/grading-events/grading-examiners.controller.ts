import {
  Body,
  Controller,
  Delete,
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
  AppointGradingExaminerSchema,
  type AppointGradingExaminerInput,
  type GradingEventOrganiserOption,
  type GradingExaminerAppointment,
  type GradingExaminerCandidate,
  ListGradingExaminersQuerySchema,
  type ListGradingExaminersQuery,
} from '@repo/contracts/grading-events';
import { ZodValidationPipe } from 'nestjs-zod';

import { CheckAbility } from '../../infrastructure/ability/check-ability.decorator.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { CurrentUser } from '../../infrastructure/auth/current-user.decorator.js';
import { RequireFeatureFlag } from '../feature-flags/require-feature-flag.decorator.js';

import { GradingExaminersService } from './grading-examiners.service.js';

/**
 * The federations' examiner register, behind the `grading-events` flag. The
 * CASL gate lets orgadmins and sysadmins keep a register; the service checks
 * the federation is one the caller administers. Everyone reads their own
 * appointments (`mine`).
 */
@ApiTags('grading-events')
@ApiCookieAuth('session')
@Controller('grading-examiners')
export class GradingExaminersController {
  constructor(private readonly service: GradingExaminersService) {}

  @Get()
  @RequireFeatureFlag('grading-events')
  @CheckAbility('manage', 'GradingExaminer')
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(ListGradingExaminersQuerySchema)) query: ListGradingExaminersQuery,
  ): Promise<GradingExaminerAppointment[]> {
    return this.service.list(user, query.organisationId);
  }

  @Get('federations')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('manage', 'GradingExaminer')
  federations(@CurrentUser() user: AuthenticatedUser): Promise<GradingEventOrganiserOption[]> {
    return this.service.federations(user);
  }

  @Get('candidates')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('manage', 'GradingExaminer')
  candidates(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(ListGradingExaminersQuerySchema)) query: ListGradingExaminersQuery,
  ): Promise<GradingExaminerCandidate[]> {
    return this.service.candidates(user, query.organisationId);
  }

  @Get('mine')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('read', 'GradingExaminer')
  mine(@CurrentUser() user: AuthenticatedUser): Promise<GradingExaminerAppointment[]> {
    return this.service.mine(user);
  }

  @Post()
  @RequireFeatureFlag('grading-events')
  @CheckAbility('manage', 'GradingExaminer')
  appoint(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(AppointGradingExaminerSchema)) input: AppointGradingExaminerInput,
  ): Promise<GradingExaminerAppointment> {
    return this.service.appoint(user, input);
  }

  @Delete(':id')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('manage', 'GradingExaminer')
  @HttpCode(HttpStatus.NO_CONTENT)
  async revoke(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.service.revoke(user, id);
  }
}
