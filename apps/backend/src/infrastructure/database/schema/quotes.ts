import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { storedFiles } from './files.js';
import { organisations } from './organisations.js';
import { user } from './users.js';

/**
 * Quotes for the dashboard. `organisation_id` is the club the quote belongs
 * to; null makes it a system standard quote (sysadmin only). One row is one
 * language. `background_file_id` is a private stored file (purpose
 * `quote-background`); without it, `fallback_background` decides the card's
 * background. See docs/superpowers/plans/2026-12-16-dashboard-and-quotes.md.
 */
export const quotes = pgTable(
  'quotes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organisationId: uuid('organisation_id').references(() => organisations.id, {
      onDelete: 'cascade',
    }),
    lang: text('lang', { enum: ['sv', 'en', 'fi'] }).notNull(),
    text: text('text').notNull(),
    originalText: text('original_text'),
    source: text('source'),
    backgroundFileId: uuid('background_file_id').references(() => storedFiles.id, {
      onDelete: 'set null',
    }),
    fallbackBackground: text('fallback_background', { enum: ['gradient', 'standard'] })
      .notNull()
      .default('gradient'),
    createdByUserId: text('created_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('quotes_organisation_lang_idx').on(t.organisationId, t.lang)],
);

export type DbQuote = typeof quotes.$inferSelect;
export type NewDbQuote = typeof quotes.$inferInsert;
