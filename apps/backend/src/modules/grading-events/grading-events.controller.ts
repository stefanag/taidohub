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
  Put,
  Query,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  CreateGradingEnrolmentSchema,
  type CreateGradingEnrolmentInput,
  type GradingEnrolmentCandidate,
  type GradingEvent,
  type GradingEventDetail,
  type GradingEventExaminerCandidate,
  type GradingEventOrganiserOption,
  ListGradingEventsQuerySchema,
  type ListGradingEventsQuery,
  type NextGradingEventResponse,
  SaveGradingEventSchema,
  type SaveGradingEventInput,
  SetGradingEventExaminersSchema,
  type SetGradingEventExaminersInput,
} from '@repo/contracts/grading-events';
import { ZodValidationPipe } from 'nestjs-zod';

import { CheckAbility } from '../../infrastructure/ability/check-ability.decorator.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { CurrentUser } from '../../infrastructure/auth/current-user.decorator.js';
import { RequireFeatureFlag } from '../feature-flags/require-feature-flag.decorator.js';

import { GradingEventsService } from './grading-events.service.js';

/**
 * Grading events, enrolment and the event's examiners, behind the
 * `grading-events` flag (404 when off). The CASL gate checks the action;
 * visibility, scope, who may enrol whom and whose appointment covers the
 * event are checked by the service on the concrete event.
 */
@ApiTags('grading-events')
@ApiCookieAuth('session')
@Controller('grading-events')
export class GradingEventsController {
  constructor(private readonly service: GradingEventsService) {}

  @Get()
  @RequireFeatureFlag('grading-events')
  @CheckAbility('read', 'GradingEvent')
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(ListGradingEventsQuerySchema)) query: ListGradingEventsQuery,
  ): Promise<GradingEvent[]> {
    return this.service.list(user, query);
  }

  @Get('next')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('read', 'GradingEvent')
  next(@CurrentUser() user: AuthenticatedUser): Promise<NextGradingEventResponse> {
    return this.service.next(user);
  }

  @Get('organisers')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('create', 'GradingEvent')
  organisers(@CurrentUser() user: AuthenticatedUser): Promise<GradingEventOrganiserOption[]> {
    return this.service.organiserOptions(user);
  }

  @Get(':id')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('read', 'GradingEvent')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GradingEventDetail> {
    return this.service.findOne(user, id);
  }

  @Post()
  @RequireFeatureFlag('grading-events')
  @CheckAbility('create', 'GradingEvent')
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(SaveGradingEventSchema)) input: SaveGradingEventInput,
  ): Promise<GradingEventDetail> {
    return this.service.create(user, input);
  }

  @Put(':id')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('update', 'GradingEvent')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(SaveGradingEventSchema)) input: SaveGradingEventInput,
  ): Promise<GradingEventDetail> {
    return this.service.update(user, id, input);
  }

  @Delete(':id')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('delete', 'GradingEvent')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.service.delete(user, id);
  }

  @Get(':id/candidates')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('create', 'GradingEnrolment')
  candidates(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GradingEnrolmentCandidate[]> {
    return this.service.candidates(user, id);
  }

  @Post(':id/enrolments')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('create', 'GradingEnrolment')
  enrol(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(CreateGradingEnrolmentSchema)) input: CreateGradingEnrolmentInput,
  ): Promise<GradingEventDetail> {
    return this.service.enrol(user, id, input);
  }

  @Delete(':id/enrolments/:enrolmentId')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('delete', 'GradingEnrolment')
  @HttpCode(HttpStatus.NO_CONTENT)
  async withdraw(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('enrolmentId', ParseUUIDPipe) enrolmentId: string,
  ): Promise<void> {
    await this.service.withdraw(user, id, enrolmentId);
  }

  @Get(':id/examiner-candidates')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('update', 'GradingEvent')
  examinerCandidates(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GradingEventExaminerCandidate[]> {
    return this.service.examinerCandidates(user, id);
  }

  @Put(':id/examiners')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('update', 'GradingEvent')
  setExaminers(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(SetGradingEventExaminersSchema))
    input: SetGradingEventExaminersInput,
  ): Promise<GradingEventDetail> {
    return this.service.setExaminers(user, id, input);
  }
}
