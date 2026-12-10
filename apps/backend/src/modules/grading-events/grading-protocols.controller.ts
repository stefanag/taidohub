import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  type GradingProtocol,
  type GradingProtocolsResponse,
  MarkCheckpointSchema,
  type MarkCheckpointInput,
  type ProtocolScore,
  SetProtocolFormSchema,
  type SetProtocolFormInput,
  UpdateGradingProtocolSchema,
  type UpdateGradingProtocolInput,
} from '@repo/contracts/grading-protocols';
import { ZodValidationPipe } from 'nestjs-zod';

import { CheckAbility } from '../../infrastructure/ability/check-ability.decorator.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { CurrentUser } from '../../infrastructure/auth/current-user.decorator.js';
import { RequireFeatureFlag } from '../feature-flags/require-feature-flag.decorator.js';

import { GradingProtocolsService } from './grading-protocols.service.js';

/**
 * Grading protocols (plan 2026-12-10-grading-protocols §4), behind the
 * `grading-events` flag. Any signed-in user passes the CASL gate; the
 * service decides who sees and records which enrolment's protocols (the
 * event's examiners, its organisers, the taidoka) and that only its examiner
 * changes a protocol.
 */
@ApiTags('grading-events')
@ApiCookieAuth('session')
@Controller()
export class GradingProtocolsController {
  constructor(private readonly service: GradingProtocolsService) {}

  @Get('grading-enrolments/:id/protocols')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('read', 'GradingProtocol')
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GradingProtocolsResponse> {
    return this.service.list(user, id);
  }

  @Post('grading-enrolments/:id/protocols')
  @HttpCode(200)
  @RequireFeatureFlag('grading-events')
  @CheckAbility('create', 'GradingProtocol')
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GradingProtocolsResponse> {
    return this.service.create(user, id);
  }

  @Put('grading-enrolments/:id/protocol-form')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('create', 'GradingProtocol')
  setForm(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(SetProtocolFormSchema)) input: SetProtocolFormInput,
  ): Promise<GradingProtocolsResponse> {
    return this.service.setForm(user, id, input);
  }

  @Put('grading-protocols/:id/marks/:key')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('update', 'GradingProtocol')
  mark(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('key') key: string,
    @Body(new ZodValidationPipe(MarkCheckpointSchema)) input: MarkCheckpointInput,
  ): Promise<ProtocolScore> {
    return this.service.mark(user, id, key, input.points, input.copiedFrom);
  }

  @Delete('grading-protocols/:id/marks/:key')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('update', 'GradingProtocol')
  clearMark(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('key') key: string,
  ): Promise<ProtocolScore> {
    return this.service.clearMark(user, id, key);
  }

  @Patch('grading-protocols/:id')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('update', 'GradingProtocol')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(UpdateGradingProtocolSchema)) input: UpdateGradingProtocolInput,
  ): Promise<GradingProtocol> {
    return this.service.update(user, id, input);
  }

  @Post('grading-protocols/:id/lock')
  @HttpCode(200)
  @RequireFeatureFlag('grading-events')
  @CheckAbility('update', 'GradingProtocol')
  lock(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GradingProtocol> {
    return this.service.lock(user, id);
  }

  @Post('grading-protocols/:id/approve')
  @HttpCode(200)
  @RequireFeatureFlag('grading-events')
  @CheckAbility('update', 'GradingProtocol')
  approve(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GradingProtocolsResponse> {
    return this.service.approve(user, id);
  }
}
