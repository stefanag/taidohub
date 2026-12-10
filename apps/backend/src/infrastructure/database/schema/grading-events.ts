import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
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
import { rankHistory } from './rank-history.js';
import { user } from './users.js';

/**
 * Grading events (docs/superpowers/plans/2026-12-08-grading-events.md,
 * phases 1 and 2). Every result is kept for the federation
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
    // The result. A pass, or a conditional pass whose condition was
    // fulfilled, points at the verified grading it registered on the taidoka.
    result: text('result', { enum: ['fail', 'pass', 'conditional_pass'] }),
    resultByUserId: text('result_by_user_id').references(() => user.id, { onDelete: 'set null' }),
    resultAt: timestamp('result_at', { withTimezone: true, mode: 'date' }),
    rankHistoryId: uuid('rank_history_id').references(() => rankHistory.id, {
      onDelete: 'set null',
    }),
    // A pass the examiner gave two steps (plan 2026-12-10-grading-protocols):
    // the second rank, and the verified grading it registered.
    twoStepRankId: uuid('two_step_rank_id').references(() => beltRanks.id, {
      onDelete: 'restrict',
    }),
    twoStepRankHistoryId: uuid('two_step_rank_history_id').references(() => rankHistory.id, {
      onDelete: 'set null',
    }),
    // Snapshot taken when the result is reported, so the federation reports
    // still describe it after an account, club or rank changes or is deleted.
    taidokaName: text('taidoka_name'),
    taidokaFirstName: text('taidoka_first_name'),
    taidokaLastName: text('taidoka_last_name'),
    taidokaBirthDate: date('taidoka_birth_date', { mode: 'string' }),
    taidokaSex: text('taidoka_sex'),
    clubOrganisationId: uuid('club_organisation_id').references(() => organisations.id, {
      onDelete: 'set null',
    }),
    clubName: text('club_name'),
    rankName: text('rank_name'),
    beltSystemName: text('belt_system_name'),
    examinerName: text('examiner_name'),
    // As the federation reports write grades ("5 Kyu"): the taidoka's rank
    // before the grading (empty when none), and the rank graded to.
    appliedGrade: text('applied_grade'),
    resultGrade: text('result_grade'),
    /** The examination score, 0–100, when the examiner gave one. */
    score: integer('score'),
  },
  (table) => ({
    oneActivePerUser: uniqueIndex('grading_enrolment_one_active_per_user')
      .on(table.eventId, table.userId)
      .where(sql`${table.withdrawnAt} IS NULL`),
    userIdx: index('grading_enrolment_user_id_idx').on(table.userId),
    resultPair: check(
      'grading_enrolment_result_pair',
      sql`(${table.result} IS NULL) = (${table.resultAt} IS NULL)`,
    ),
    scoreRange: check(
      'grading_enrolment_score_range',
      sql`${table.score} IS NULL OR ${table.score} BETWEEN 0 AND 100`,
    ),
  }),
);

/**
 * A federation's register of official examiners: who may examine at the
 * federation's gradings and its clubs' (an international appointment covers
 * every grading), and the highest rank they may grade to. The cap is a rank,
 * compared along the ladder's "next rank" chain, so "up to 1st dan" also
 * covers every kyu rank. One active appointment per federation and user;
 * revoking keeps the row.
 */
export const gradingExaminers = pgTable(
  'grading_examiner',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organisationId: uuid('organisation_id')
      .notNull()
      .references(() => organisations.id, { onDelete: 'restrict' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    maxRankId: uuid('max_rank_id')
      .notNull()
      .references(() => beltRanks.id, { onDelete: 'restrict' }),
    appointedByUserId: text('appointed_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    appointedAt: timestamp('appointed_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    revokedAt: timestamp('revoked_at', { withTimezone: true, mode: 'date' }),
    revokedByUserId: text('revoked_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
  },
  (table) => ({
    oneActive: uniqueIndex('grading_examiner_one_active')
      .on(table.organisationId, table.userId)
      .where(sql`${table.revokedAt} IS NULL`),
    userIdx: index('grading_examiner_user_id_idx').on(table.userId),
  }),
);

/** Who examines at an event; one may be the head examiner. */
export const gradingEventExaminers = pgTable(
  'grading_event_examiner',
  {
    eventId: uuid('event_id')
      .notNull()
      .references(() => gradingEvents.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    isHead: boolean('is_head').notNull().default(false),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.eventId, table.userId] }),
    userIdx: index('grading_event_examiner_user_id_idx').on(table.userId),
  }),
);

export type DbGradingEvent = typeof gradingEvents.$inferSelect;
export type DbNewGradingEvent = typeof gradingEvents.$inferInsert;
export type DbGradingEnrolment = typeof gradingEnrolments.$inferSelect;
export type DbNewGradingEnrolment = typeof gradingEnrolments.$inferInsert;
/**
 * The condition of a conditional pass (plan phase 3): what the taidoka must
 * still show or redo, by when, and which examiner follows it up. It stays
 * active until an examiner resolves it: fulfilled registers the rank (dated
 * the grading day, §9 D5), not fulfilled leaves the grading failed. Kept for
 * the federation reports (`ON DELETE RESTRICT`).
 */
export const gradingConditions = pgTable(
  'grading_condition',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    enrolmentId: uuid('enrolment_id')
      .notNull()
      .unique()
      .references(() => gradingEnrolments.id, { onDelete: 'restrict' }),
    description: text('description').notNull(),
    deadline: date('deadline', { mode: 'string' }).notNull(),
    // NULL once the examiner's account is deleted; another examiner of the
    // event can still resolve it.
    responsibleExaminerId: text('responsible_examiner_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    status: text('status', { enum: ['active', 'fulfilled', 'not_fulfilled'] })
      .notNull()
      .default('active'),
    resolvedByUserId: text('resolved_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    resolvedAt: timestamp('resolved_at', { withTimezone: true, mode: 'date' }),
    resolutionNote: text('resolution_note'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    responsibleIdx: index('grading_condition_responsible_status_idx').on(
      table.responsibleExaminerId,
      table.status,
    ),
    resolvedPair: check(
      'grading_condition_resolved_pair',
      sql`(${table.status} = 'active') = (${table.resolvedAt} IS NULL)`,
    ),
  }),
);

export type DbGradingCondition = typeof gradingConditions.$inferSelect;
export type DbGradingExaminer = typeof gradingExaminers.$inferSelect;
export type DbGradingEventExaminer = typeof gradingEventExaminers.$inferSelect;
