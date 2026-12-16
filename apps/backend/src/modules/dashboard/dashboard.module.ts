import { Module } from '@nestjs/common';

import { ClubJoinRequestsModule } from '../club-join-requests/club-join-requests.module.js';
import { FeatureFlagsModule } from '../feature-flags/feature-flags.module.js';
import { GradingEventsModule } from '../grading-events/grading-events.module.js';
import { PendingOperationsModule } from '../pending-operations/pending-operations.module.js';

import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';

/**
 * The dashboard's "needs attention" counts. No table and no repository: it
 * only reads through the owning modules' exported services. No ability
 * contributor either: each count is scoped by its own module.
 * FeatureFlagsModule: a count is skipped while its feature is off.
 */
@Module({
  imports: [
    ClubJoinRequestsModule,
    FeatureFlagsModule,
    PendingOperationsModule,
    GradingEventsModule,
  ],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
