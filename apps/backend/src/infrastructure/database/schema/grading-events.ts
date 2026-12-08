import { sql } from 'drizzle-orm';
import {
  date,
  index,
  pgTable,
  primaryKey,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { beltRanks } from './belt-ranks.js';
import { organisations } from './organisations.js';
import { user } from './users.js';

/**
 * Grading events (docs/superpowers/plans/2026-12-08-grading-events.md,
 * phase 1). Results come in phase 2; every result is kept for the federation
 * reports, so an event and its enrolments are never deleted once someone has
 * enrolled (`ON DELETE RESTRICT`), and an enrolment outlives the taidoka's
 * account (`user_id` goes NULL).
 */
export const gradingEvents = pgTable(
  'grading_event',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    date: date('date', { mode: 'string' }).notNull(),
    startsAt: time('starts_at'),
    location: text('location'),
    title: text('title'),
    notes: text('notes'),
    enrolmentClosesOn: date('enrolment_closes_on', { mode: 'string' }),
    status: text('status', { enum: ['draft', 'published', 'cancelled'] })
      .notNull()
      .default('draft'),
    createdByUserId: text('created_by_user_id').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    dateIdx: index('grading_event_date_idx').on(table.date),
    organisationIdx: index('grading_event_organisation_id_idx').on(table.organisationId),
  }),
);

/** The ranks that can be graded to at an event. */
export const gradingEventRanks = pgTable(
  'grading_event_rank',
  {
    eventId: uuid('event_id')
      .notNull()
      .references(() => gradingEvents.id, { onDelete: 'cascade' }),
    rankId: uuid('rank_id')
      .notNull()
      .references(() => beltRanks.id, { onDelete: 'restrict' }),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.eventId, table.rankId] }),
  }),
);

/** A taidoka enrolled in an event, to one of its ranks. */
export const gradingEnrolments = pgTable(
  'grading_enrolment',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => gradingEvents.id, { onDelete: 'restrict' }),
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    rankId: uuid('rank_id')
      .notNull()
      .references(() => beltRanks.id, { onDelete: 'restrict' }),
    enrolledByUserId: text('enrolled_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    enrolledAt: timestamp('enrolled_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    withdrawnAt: timestamp('withdrawn_at', { withTimezone: true, mode: 'date' }),
    withdrawnByUserId: text('withdrawn_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
  },
  (table) => ({
    oneActivePerUser: uniqueIndex('grading_enrolment_one_active_per_user')
      .on(table.eventId, table.userId)
      .where(sql`${table.withdrawnAt} IS NULL`),
    userIdx: index('grading_enrolment_user_id_idx').on(table.userId),
  }),
);

export type DbGradingEvent = typeof gradingEvents.$inferSelect;
export type DbNewGradingEvent = typeof gradingEvents.$inferInsert;
export type DbGradingEnrolment = typeof gradingEnrolments.$inferSelect;
export type DbNewGradingEnrolment = typeof gradingEnrolments.$inferInsert;
