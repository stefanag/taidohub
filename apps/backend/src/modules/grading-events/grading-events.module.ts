import { Module } from '@nestjs/common';

import { AuditLogModule } from '../audit-log/audit-log.module.js';
import { BeltCatalogModule } from '../belt-catalog/belt-catalog.module.js';
import { LegalDocumentsModule } from '../legal-documents/legal-documents.module.js';
import { MembershipsModule } from '../memberships/memberships.module.js';
import { OrganisationsModule } from '../organisations/organisations.module.js';
import { RankHistoryModule } from '../rank-history/rank-history.module.js';

import { GradingConditionsController } from './grading-conditions.controller.js';
import { GradingEventsAbilityRules } from './grading-events.abilities.js';
import { GradingEventsController } from './grading-events.controller.js';
import { GradingEventsRepository } from './grading-events.repository.js';
import { GradingEventsService } from './grading-events.service.js';
import { GradingExaminersController } from './grading-examiners.controller.js';
import { GradingExaminersRepository } from './grading-examiners.repository.js';
import { GradingExaminersService } from './grading-examiners.service.js';
import { GradingGuestController } from './grading-guest.controller.js';
import { GradingGuestMailer } from './grading-guest.mailer.js';
import { GradingGuestRepository } from './grading-guest.repository.js';
import { GradingGuestService } from './grading-guest.service.js';
import { GradingProtocolsController } from './grading-protocols.controller.js';
import { GradingProtocolsRepository } from './grading-protocols.repository.js';
import { GradingProtocolsService } from './grading-protocols.service.js';
import { GradingReportsController } from './grading-reports.controller.js';
import { GradingReportsService } from './grading-reports.service.js';
import { GradingResultsController } from './grading-results.controller.js';

/**
 * Grading events, the examiner register and results (plan 2026-12-08,
 * phases 1–4), and grading protocols (plan 2026-12-10). Reaches other modules through their services only: the
 * organisation tree (OrganisationsService), a taidoka's memberships
 * (MembershipsService), the rank ladders (BeltRanksService), and the grading
 * history (RankHistoryService: the latest passed grading, and registering or
 * removing an event's pass), the platform's privacy notice for guests
 * (LegalDocumentsService, plan 2026-12-19), and the audit log. DatabaseModule and
 * AbilityModule are global.
 */
@Module({
  imports: [
    AuditLogModule,
    BeltCatalogModule,
    LegalDocumentsModule,
    MembershipsModule,
    OrganisationsModule,
    RankHistoryModule,
  ],
  controllers: [
    GradingEventsController,
    GradingExaminersController,
    GradingResultsController,
    GradingConditionsController,
    GradingReportsController,
    GradingProtocolsController,
    GradingGuestController,
  ],
  providers: [
    GradingEventsRepository,
    GradingExaminersRepository,
    GradingEventsService,
    GradingExaminersService,
    GradingReportsService,
    GradingProtocolsRepository,
    GradingProtocolsService,
    GradingEventsAbilityRules,
    GradingGuestRepository,
    GradingGuestMailer,
    GradingGuestService,
  ],
  // The account export includes the user's own results and appointments.
  exports: [GradingEventsService, GradingExaminersService, GradingProtocolsService],
})
export class GradingEventsModule {}
