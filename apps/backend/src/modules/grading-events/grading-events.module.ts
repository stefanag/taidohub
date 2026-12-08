import { Module } from '@nestjs/common';

import { AuditLogModule } from '../audit-log/audit-log.module.js';
import { BeltCatalogModule } from '../belt-catalog/belt-catalog.module.js';
import { MembershipsModule } from '../memberships/memberships.module.js';
import { OrganisationsModule } from '../organisations/organisations.module.js';
import { RankHistoryModule } from '../rank-history/rank-history.module.js';

import { GradingEventsAbilityRules } from './grading-events.abilities.js';
import { GradingEventsController } from './grading-events.controller.js';
import { GradingEventsRepository } from './grading-events.repository.js';
import { GradingEventsService } from './grading-events.service.js';

/**
 * Grading events (plan 2026-12-08, phase 1). Reaches other modules through
 * their services only: the organisation tree (OrganisationsService), a
 * taidoka's memberships (MembershipsService), the rank ladders
 * (BeltRanksService), the latest passed grading (RankHistoryService) and the
 * audit log. DatabaseModule and AbilityModule are global.
 */
@Module({
  imports: [
    AuditLogModule,
    BeltCatalogModule,
    MembershipsModule,
    OrganisationsModule,
    RankHistoryModule,
  ],
  controllers: [GradingEventsController],
  providers: [GradingEventsRepository, GradingEventsService, GradingEventsAbilityRules],
})
export class GradingEventsModule {}
