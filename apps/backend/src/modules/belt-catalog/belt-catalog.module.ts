import { Module } from '@nestjs/common';

import { FilesModule } from '../files/files.module.js';
import { GradingRequirementsModule } from '../grading-requirements/grading-requirements.module.js';

import { BeltRanksController } from './belt-ranks.controller.js';
import { BeltRanksRepository } from './belt-ranks.repository.js';
import { BeltRanksService } from './belt-ranks.service.js';
import { BeltSystemsController } from './belt-systems.controller.js';
import { BeltSystemsRepository } from './belt-systems.repository.js';
import { BeltSystemsService } from './belt-systems.service.js';
import { PublicBeltRanksController } from './public-belt-ranks.controller.js';
import { ShogoTitlesController } from './shogo-titles.controller.js';
import { ShogoTitlesRepository } from './shogo-titles.repository.js';
import { ShogoTitlesService } from './shogo-titles.service.js';

/**
 * `GradingRequirementsModule` is imported so `BeltRanksService` can inject
 * `RankRequirementsService`/`RequirementSetsService` to populate the
 * `requirements` field of `findPublicBySlug`'s response (Task 25). No
 * reverse dependency exists — `GradingRequirementsModule` does not import
 * `BeltCatalogModule` — so this does not introduce a cycle.
 *
 * `FilesModule` is imported for `FilesService`: a rank's or a shogo title's
 * picture is a stored file (purpose `belt-image`), uploaded through
 * `PUT /api/ranks/:id/image` or `PUT /api/shogo-titles/:code/image`.
 */
@Module({
  imports: [GradingRequirementsModule, FilesModule],
  providers: [
    BeltSystemsRepository,
    BeltSystemsService,
    BeltRanksRepository,
    BeltRanksService,
    ShogoTitlesRepository,
    ShogoTitlesService,
  ],
  exports: [
    BeltSystemsRepository,
    BeltSystemsService,
    BeltRanksRepository,
    BeltRanksService,
    ShogoTitlesRepository,
    ShogoTitlesService,
  ],
  controllers: [BeltSystemsController, BeltRanksController, ShogoTitlesController, PublicBeltRanksController],
})
export class BeltCatalogModule {}
