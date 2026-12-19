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
  Req,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  type GradingGuestApplication,
  GradingGuestApplicationInputSchema,
  type GradingGuestApplicationInput,
  type GradingGuestApplicationView,
  type GradingGuestApplyResponse,
  type GradingGuestForm,
  type GradingGuestLink,
  GradingGuestTokenSchema,
  type GradingGuestTokenInput,
  type GuestGradingClaim,
} from '@repo/contracts/grading-events';
import { LegalLocaleSchema, type LegalLocale } from '@repo/contracts/legal-documents';
import { ZodValidationPipe } from 'nestjs-zod';

import { CheckAbility } from '../../infrastructure/ability/check-ability.decorator.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { CurrentUser } from '../../infrastructure/auth/current-user.decorator.js';
import { Public } from '../../infrastructure/auth/public.decorator.js';
import { RequireFeatureFlag } from '../feature-flags/require-feature-flag.decorator.js';
import { clientKey } from '../registration/registration.controller.js';

import { GradingGuestService } from './grading-guest.service.js';

import type { Request } from 'express';

const FLAG = 'guest-grading-enrolment';

/**
 * Guest enrolment through a grading's shared link
 * (plan 2026-12-19-guest-grading-enrolment), behind the
 * `guest-grading-enrolment` flag (404 when off).
 *
 * The `grading-guest/*` routes are public and authorised by the token in the
 * path or body. The rest need a session: the CASL gate checks the action, the
 * service checks that the caller organises (the link) or examines (the
 * applications) the concrete event.
 */
@ApiTags('grading-guest')
@Controller()
export class GradingGuestController {
  constructor(private readonly service: GradingGuestService) {}

  @Get('grading-guest/form/:token')
  @Public()
  @RequireFeatureFlag(FLAG)
  form(
    @Param('token') token: string,
    @Query('locale', new ZodValidationPipe(LegalLocaleSchema.optional())) locale?: LegalLocale,
  ): Promise<GradingGuestForm> {
    return this.service.form(token, locale);
  }

  @Post('grading-guest/form/:token')
  @Public()
  @RequireFeatureFlag(FLAG)
  @HttpCode(HttpStatus.ACCEPTED)
  apply(
    @Param('token') token: string,
    @Body(new ZodValidationPipe(GradingGuestApplicationInputSchema))
    input: GradingGuestApplicationInput,
    @Req() req: Request,
  ): Promise<GradingGuestApplyResponse> {
    return this.service.apply(token, input, clientKey(req));
  }

  @Post('grading-guest/confirm')
  @Public()
  @RequireFeatureFlag(FLAG)
  @HttpCode(HttpStatus.OK)
  confirm(
    @Body(new ZodValidationPipe(GradingGuestTokenSchema)) input: GradingGuestTokenInput,
  ): Promise<GradingGuestApplicationView> {
    return this.service.confirm(input.token);
  }

  @Get('grading-guest/manage/:token')
  @Public()
  @RequireFeatureFlag(FLAG)
  manage(@Param('token') token: string): Promise<GradingGuestApplicationView> {
    return this.service.manage(token);
  }

  @Delete('grading-guest/manage/:token')
  @Public()
  @RequireFeatureFlag(FLAG)
  withdraw(@Param('token') token: string): Promise<GradingGuestApplicationView> {
    return this.service.withdraw(token);
  }

  @Put('grading-events/:id/guest-link')
  @ApiCookieAuth('session')
  @RequireFeatureFlag(FLAG)
  @CheckAbility('update', 'GradingEvent')
  linkOn(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GradingGuestLink> {
    return this.service.setLink(user, id, true);
  }

  @Delete('grading-events/:id/guest-link')
  @ApiCookieAuth('session')
  @RequireFeatureFlag(FLAG)
  @CheckAbility('update', 'GradingEvent')
  linkOff(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GradingGuestLink> {
    return this.service.setLink(user, id, false);
  }

  @Get('grading-events/:id/guest-applications')
  @ApiCookieAuth('session')
  @RequireFeatureFlag(FLAG)
  @CheckAbility('update', 'GradingEnrolment')
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<GradingGuestApplication[]> {
    return this.service.list(user, id);
  }

  @Post('grading-events/:id/guest-applications/:applicationId/approve')
  @ApiCookieAuth('session')
  @RequireFeatureFlag(FLAG)
  @CheckAbility('update', 'GradingEnrolment')
  @HttpCode(HttpStatus.OK)
  approve(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
  ): Promise<GradingGuestApplication> {
    return this.service.decide(user, id, applicationId, true);
  }

  @Post('grading-events/:id/guest-applications/:applicationId/decline')
  @ApiCookieAuth('session')
  @RequireFeatureFlag(FLAG)
  @CheckAbility('update', 'GradingEnrolment')
  @HttpCode(HttpStatus.OK)
  decline(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
  ): Promise<GradingGuestApplication> {
    return this.service.decide(user, id, applicationId, false);
  }

  @Post('grading-events/:id/guest-applications/:applicationId/resend-result')
  @ApiCookieAuth('session')
  @RequireFeatureFlag(FLAG)
  @CheckAbility('update', 'GradingEnrolment')
  @HttpCode(HttpStatus.OK)
  resendResult(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
  ): Promise<GradingGuestApplication> {
    return this.service.resendResult(user, id, applicationId);
  }

  @Get('me/guest-gradings')
  @ApiCookieAuth('session')
  @RequireFeatureFlag(FLAG)
  @CheckAbility('update', 'GradingEnrolment')
  claims(@CurrentUser() user: AuthenticatedUser): Promise<GuestGradingClaim[]> {
    return this.service.claims(user);
  }

  @Post('me/guest-gradings/:applicationId/claim')
  @ApiCookieAuth('session')
  @RequireFeatureFlag(FLAG)
  @CheckAbility('update', 'GradingEnrolment')
  @HttpCode(HttpStatus.NO_CONTENT)
  claim(
    @CurrentUser() user: AuthenticatedUser,
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
  ): Promise<void> {
    return this.service.claim(user, applicationId);
  }
}
