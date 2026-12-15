import { Module } from '@nestjs/common';

import { FilesController } from './files.controller.js';
import { FilesRepository } from './files.repository.js';
import { FilesService } from './files.service.js';

/**
 * Uploaded files on the file area (`UPLOAD_DIR`). Imports nothing:
 * `DatabaseModule`, `AbilityModule` and the config are global. No ability
 * contributor either: a file has no CASL subject of its own; who may upload
 * one is the owner's rule (e.g. `manage BeltRank`) and who may read one is
 * its purpose's rule (`file-purposes.ts`).
 *
 * `FilesService` is exported so owners (belt ranks today) store, link and
 * remove their files through it; `FilesRepository` stays private.
 */
@Module({
  controllers: [FilesController],
  providers: [FilesService, FilesRepository],
  exports: [FilesService],
})
export class FilesModule {}
