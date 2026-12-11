import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  SetTourStatusSchema,
  TourIdSchema,
  type SetTourStatusInput,
  type TourId,
  type UserTour,
} from '@repo/contracts/guided-tours';
import { ZodValidationPipe } from 'nestjs-zod';

import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { CurrentUser } from '../../infrastructure/auth/current-user.decorator.js';
import { RequireFeatureFlag } from '../feature-flags/require-feature-flag.decorator.js';

import { GuidedToursService } from './guided-tours.service.js';

/**
 * The caller's own tour outcomes. Self-scoped like the training goal: no
 * user id in any path, the session decides whose rows are read or written.
 * Behind the `guided-tour` flag (404 when off).
 */
@ApiTags('guided-tours')
@ApiCookieAuth('session')
@Controller('me/tours')
export class GuidedToursController {
  constructor(private readonly service: GuidedToursService) {}

  @Get()
  @RequireFeatureFlag('guided-tour')
  list(@CurrentUser() user: AuthenticatedUser): Promise<UserTour[]> {
    return this.service.list(user);
  }

  @Put(':tourId')
  @RequireFeatureFlag('guided-tour')
  set(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tourId', new ZodValidationPipe(TourIdSchema)) tourId: TourId,
    @Body(new ZodValidationPipe(SetTourStatusSchema)) input: SetTourStatusInput,
  ): Promise<UserTour> {
    return this.service.set(user, tourId, input);
  }
}
