import { Module } from '@nestjs/common';

import { GuidedToursController } from './guided-tours.controller.js';
import { GuidedToursRepository } from './guided-tours.repository.js';
import { GuidedToursService } from './guided-tours.service.js';

/**
 * Guided tours: each user's outcome per tour (help and guided tour plan,
 * stage 2).
 *
 * No imports: DatabaseModule and the feature-flag guard are global, and no
 * other module's data is needed. No ability contributor: like the training
 * goal, every read and write is keyed on the session user, so there is no
 * row lookup by id for a CASL rule to check. Nothing is exported; only the
 * user's own requests read these rows.
 */
@Module({
  controllers: [GuidedToursController],
  providers: [GuidedToursRepository, GuidedToursService],
})
export class GuidedToursModule {}
