import { sql } from 'drizzle-orm';
import { check, integer, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

import { user } from './users.js';

/**
 * Each user's outcome for each guided tour (completed or dismissed), with the
 * tour's version at the time. No row means the tour has not been offered or
 * answered yet. See docs/superpowers/plans/2026-12-11-help-and-guided-tour.md.
 */
export const userTours = pgTable(
  'user_tour',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    tourId: text('tour_id').notNull(),
    version: integer('version').notNull(),
    status: text('status', { enum: ['completed', 'dismissed'] }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.tourId] }),
    check('user_tour_status', sql`${t.status} IN ('completed', 'dismissed')`),
    check('user_tour_version', sql`${t.version} >= 1`),
  ],
);

export type DbUserTour = typeof userTours.$inferSelect;
