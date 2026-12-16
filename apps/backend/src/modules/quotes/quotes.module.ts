import { Module } from '@nestjs/common';

import { FilesModule } from '../files/files.module.js';
import { MembershipsModule } from '../memberships/memberships.module.js';
import { OrganisationsModule } from '../organisations/organisations.module.js';

import { QuotesAbilityRules } from './quotes.abilities.js';
import { QuotesController } from './quotes.controller.js';
import { QuotesRepository } from './quotes.repository.js';
import { QuotesService } from './quotes.service.js';

/**
 * Dashboard quotes (docs/superpowers/plans/2026-12-16-dashboard-and-quotes.md).
 *
 * Imports: FilesModule for a quote's private background picture,
 * MembershipsModule and OrganisationsModule for which club a user's quotes
 * come from and which clubs they may manage. DatabaseModule and
 * AbilityModule are global. QuotesService is exported for the dashboard
 * module; QuotesRepository stays private.
 */
@Module({
  imports: [FilesModule, MembershipsModule, OrganisationsModule],
  controllers: [QuotesController],
  providers: [QuotesRepository, QuotesService, QuotesAbilityRules],
  exports: [QuotesService],
})
export class QuotesModule {}
