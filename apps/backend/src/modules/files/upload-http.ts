import { type NestExpressApplication } from '@nestjs/platform-express';

import { MAX_UPLOAD_BYTES, UPLOAD_TYPES } from './file-purposes.js';
import { storedFileHeaders } from './file.response.js';
import { FilesService } from './files.service.js';

/**
 * The HTTP set-up uploads need, shared by `main.ts` and the e2e app factory:
 *
 * - Uploads are sent as the file itself (`PUT /api/ranks/:id/image`, body =
 *   the file, `Content-Type` = its type), so every type some purpose allows
 *   is read as raw bytes, up to the largest limit any purpose has. Each
 *   purpose's own limit is checked in `FilesService.store`.
 * - Public files are served at `/files/*` from `<UPLOAD_DIR>/public`, with the
 *   same headers as Caddy gives them. In staging and production Caddy
 *   answers `/files/*` itself and the request never reaches the app; this is
 *   for development and tests, where there is no Caddy.
 */
export function setUpUploads(app: NestExpressApplication): void {
  app.useBodyParser('raw', { type: UPLOAD_TYPES, limit: MAX_UPLOAD_BYTES });
  const files = app.get(FilesService);
  const headers = storedFileHeaders('public');
  app.useStaticAssets(files.publicDir, {
    prefix: '/files/',
    index: false,
    dotfiles: 'deny',
    setHeaders: (res) => {
      for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
    },
  });
}
