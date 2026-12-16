import { FILE_PURPOSES, type FilePurpose, type FilePurposePolicy } from '@repo/contracts/files';

import { type AppAbility } from '../../infrastructure/ability/ability.types.js';

import type { DbStoredFile } from '../../infrastructure/database/schema/index.js';

/**
 * The backend half of each purpose's policy: who may read a file of that
 * purpose through `GET /api/files/:id`. The types, size and visibility come
 * from `FILE_PURPOSES` in @repo/contracts/files, shared with the web app.
 *
 * Who may upload, replace or remove a file is decided by the endpoint of what
 * the file belongs to (e.g. `PUT /api/ranks/:id/image` needs `manage
 * BeltRank`), with that thing's own CASL rules, so it isn't repeated here.
 *
 *   belt-image        public; anyone signed in may also read it through the
 *                     API (everyone else reads it at /files/…)
 *   quote-background  private; anyone signed in (decision 4 in
 *                     docs/superpowers/plans/2026-12-16-dashboard-and-quotes.md)
 *
 * A new purpose: add it to `FILE_PURPOSES`, add its read rule here (a
 * private purpose names the CASL check on what the file belongs to), and
 * give the owner an upload endpoint that calls `FilesService.replace`.
 */
export interface FilePurposeRules extends FilePurposePolicy {
  canRead: (ability: AppAbility, file: DbStoredFile) => boolean;
}

export const FILE_PURPOSE_RULES: Record<FilePurpose, FilePurposeRules> = {
  'belt-image': { ...FILE_PURPOSES['belt-image'], canRead: () => true },
  'quote-background': { ...FILE_PURPOSES['quote-background'], canRead: () => true },
};

/** The largest upload any purpose allows: the raw body parser's limit. */
export const MAX_UPLOAD_BYTES = Math.max(
  ...Object.values(FILE_PURPOSES).map((p) => p.maxBytes as number),
);

/** Every type some purpose allows: the raw body parser reads these as bytes. */
export const UPLOAD_TYPES = [
  ...new Set(Object.values(FILE_PURPOSES).flatMap((p) => [...p.types] as string[])),
];
