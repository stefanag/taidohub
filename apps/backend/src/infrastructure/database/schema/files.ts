import { index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { user } from './users.js';

/**
 * An uploaded file. Only the metadata lives here; the bytes are a file on
 * the file area (`UPLOAD_DIR`), at `<visibility>/<id>.<ext>`. Public files
 * are served by the web server at `/files/<id>.<ext>`; private files only
 * through the API. `purpose` (see `FILE_PURPOSES` in @repo/contracts/files)
 * decides the allowed types, size, visibility and permissions. The row that
 * uses the file (e.g. `belt_ranks.image_file_id`) points here; a file is
 * deleted with the row that used it.
 */
export const storedFiles = pgTable(
  'stored_files',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    purpose: text('purpose').notNull(),
    visibility: text('visibility', { enum: ['public', 'private'] }).notNull(),
    contentType: text('content_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    originalName: text('original_name'),
    createdByUserId: text('created_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('stored_files_purpose_idx').on(t.purpose)],
);

export type DbStoredFile = typeof storedFiles.$inferSelect;
export type NewDbStoredFile = typeof storedFiles.$inferInsert;
