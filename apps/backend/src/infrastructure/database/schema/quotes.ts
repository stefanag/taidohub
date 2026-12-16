import { boolean, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { storedFiles } from './files.js';
import { organisations } from './organisations.js';
import { user } from './users.js';

/**
 * Quotes for the dashboard. `organisation_id` is the club the quote belongs
 * to; null makes it a system standard quote (sysadmin only). One row is one
 * quote in Swedish, English and Finnish (`text_*` required, `source_*`
 * optional). `background_file_id` is a private stored file (purpose
 * `quote-background`), the same for all three languages; without it,
 * `fallback_background` decides the card's background. See
 * docs/superpowers/plans/2026-12-16-multilingual-quotes.md.
 */
export const quotes = pgTable(
  'quotes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organisationId: uuid('organisation_id').references(() => organisations.id, {
      onDelete: 'cascade',
    }),
    textSv: text('text_sv').notNull(),
    textEn: text('text_en').notNull(),
    textFi: text('text_fi').notNull(),
    originalText: text('original_text'),
    sourceSv: text('source_sv'),
    sourceEn: text('source_en'),
    sourceFi: text('source_fi'),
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
  (t) => [index('quotes_organisation_idx').on(t.organisationId)],
);

export type DbQuote = typeof quotes.$inferSelect;
export type NewDbQuote = typeof quotes.$inferInsert;

/**
 * A club's quote settings; a club without a row uses the defaults.
 * `include_system_quotes`: whether the system standard quotes are drawn
 * together with the club's own (default true).
 */
export const quoteSettings = pgTable('quote_settings', {
  organisationId: uuid('organisation_id')
    .primaryKey()
    .references(() => organisations.id, { onDelete: 'cascade' }),
  includeSystemQuotes: boolean('include_system_quotes').notNull().default(true),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type DbQuoteSettings = typeof quoteSettings.$inferSelect;
