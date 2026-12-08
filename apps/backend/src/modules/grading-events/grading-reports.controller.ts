import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiCookieAuth, ApiProduces, ApiTags } from '@nestjs/swagger';
import {
  type GradingOrganisation,
  GradingReportQuerySchema,
  type GradingReportQuery,
  type GradingReportRow,
} from '@repo/contracts/grading-events';
import { type Response } from 'express';
import { ZodValidationPipe } from 'nestjs-zod';

import { CheckAbility } from '../../infrastructure/ability/check-ability.decorator.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { CurrentUser } from '../../infrastructure/auth/current-user.decorator.js';
import { RequireFeatureFlag } from '../feature-flags/require-feature-flag.decorator.js';

import { GradingReportsService } from './grading-reports.service.js';

/**
 * The grading report for the federations, behind the `grading-events` flag:
 * the passed gradings as rows, or as a CSV file in the federations' columns.
 */
@ApiTags('grading-events')
@ApiCookieAuth('session')
@Controller('grading-results')
export class GradingReportsController {
  constructor(private readonly service: GradingReportsService) {}

  @Get()
  @RequireFeatureFlag('grading-events')
  @CheckAbility('read', 'GradingResult')
  rows(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(GradingReportQuerySchema)) query: GradingReportQuery,
  ): Promise<GradingReportRow[]> {
    return this.service.rows(user, query);
  }

  @Get('organisations')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('read', 'GradingResult')
  organisations(@CurrentUser() user: AuthenticatedUser): Promise<GradingOrganisation[]> {
    return this.service.organisationOptions(user);
  }

  @Get('csv')
  @RequireFeatureFlag('grading-events')
  @CheckAbility('read', 'GradingResult')
  @ApiProduces('text/csv')
  async csv(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(GradingReportQuerySchema)) query: GradingReportQuery,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const body = await this.service.csv(user, query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="grading-results-${query.from}-${query.to}.csv"`,
    );
    return body;
  }
}
