import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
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
    // The code of the shared guest-enrolment link (plan 2026-12-19); NULL
    // while the link is off. Renewing it gives a new code.
    guestLinkToken: text('guest_link_token').unique(),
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
    // The grading checklist every protocol of this enrolment uses
    // (plan 2026-12-10-grading-protocols); set with the first protocol.
    protocolForm: text('protocol_form', { enum: ['tai_in', 'sei', 'mei'] }),
    protocolFormVersion: text('protocol_form_version'),
    // The approved protocol the result was reported on, when there was one.
    protocolId: uuid('protocol_id').references((): AnyPgColumn => gradingProtocols.id, {
      onDelete: 'set null',
    }),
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

/**
 * A taidoka's enrolment through the grading's shared link, without an
 * account (plan 2026-12-19-guest-grading-enrolment). It counts once the
 * guest confirms their email (`pending`) and joins the grading's list once
 * an examiner of the event approves it: approval inserts a normal
 * enrolment with `user_id` NULL and links it here. The person's details are
 * everything the federation report needs. Tokens are kept as SHA-256 hashes;
 * the email and tokens are erased 12 months after the grading.
 */
export const gradingGuestApplications = pgTable(
  'grading_guest_application',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => gradingEvents.id, { onDelete: 'restrict' }),
    rankId: uuid('rank_id')
      .notNull()
      .references(() => beltRanks.id, { onDelete: 'restrict' }),
    heldRankId: uuid('held_rank_id').references(() => beltRanks.id, { onDelete: 'restrict' }),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    birthDate: date('birth_date', { mode: 'string' }).notNull(),
    sex: text('sex', { enum: ['F', 'M', 'X'] }).notNull(),
    clubOrganisationId: uuid('club_organisation_id').references(() => organisations.id, {
      onDelete: 'set null',
    }),
    email: text('email'),
    locale: text('locale').notNull().default('en'),
    privacyVersionId: uuid('privacy_version_id'),
    confirmTokenHash: text('confirm_token_hash').unique(),
    confirmExpiresAt: timestamp('confirm_expires_at', { withTimezone: true, mode: 'date' }),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true, mode: 'date' }),
    manageTokenHash: text('manage_token_hash').unique(),
    status: text('status', {
      enum: ['unconfirmed', 'pending', 'approved', 'declined', 'withdrawn'],
    })
      .notNull()
      .default('unconfirmed'),
    decidedByUserId: text('decided_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    decidedAt: timestamp('decided_at', { withTimezone: true, mode: 'date' }),
    enrolmentId: uuid('enrolment_id')
      .unique()
      .references(() => gradingEnrolments.id, { onDelete: 'restrict' }),
    // When the last result mail went out, and whether the last attempt
    // failed (an examiner can then send it again).
    resultMailedAt: timestamp('result_mailed_at', { withTimezone: true, mode: 'date' }),
    resultMailFailed: boolean('result_mail_failed').notNull().default(false),
    erasedAt: timestamp('erased_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    oneOpenPerEmail: uniqueIndex('grading_guest_application_one_open_per_email')
      .on(table.eventId, table.email)
      .where(sql`${table.status} IN ('unconfirmed', 'pending', 'approved')`),
    eventIdx: index('grading_guest_application_event_id_idx').on(table.eventId),
    emailIdx: index('grading_guest_application_email_idx').on(table.email),
  }),
);

export type DbGradingGuestApplication = typeof gradingGuestApplications.$inferSelect;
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

/**
 * One examiner's protocol of one enrolment, on the enrolment's checklist
 * (plan 2026-12-10-grading-protocols §3.4). The technical score is
 * recomputed from the marks on every change.
 */
export const gradingProtocols = pgTable(
  'grading_protocol',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    enrolmentId: uuid('enrolment_id')
      .notNull()
      .references(() => gradingEnrolments.id, { onDelete: 'restrict' }),
    // NULL once the examiner's account is deleted; the name stays.
    examinerUserId: text('examiner_user_id').references(() => user.id, { onDelete: 'set null' }),
    examinerName: text('examiner_name').notNull(),
    isHead: boolean('is_head').notNull().default(false),
    technicalScore: integer('technical_score').notNull().default(100),
    writtenScore: integer('written_score'),
    goodPoints: text('good_points'),
    badPoints: text('bad_points'),
    generalComment: text('general_comment'),
    /** Notes per item or section key. */
    notes: jsonb('notes')
      .$type<Record<string, string>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    lockedAt: timestamp('locked_at', { withTimezone: true, mode: 'date' }),
    approvedAt: timestamp('approved_at', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    onePerExaminer: uniqueIndex('grading_protocol_enrolment_examiner_unique').on(
      table.enrolmentId,
      table.examinerUserId,
    ),
    oneApproved: uniqueIndex('grading_protocol_one_approved')
      .on(table.enrolmentId)
      .where(sql`${table.approvedAt} IS NOT NULL`),
    examinerIdx: index('grading_protocol_examiner_user_id_idx').on(table.examinerUserId),
    technicalRange: check(
      'grading_protocol_technical_score_range',
      sql`${table.technicalScore} BETWEEN 0 AND 100`,
    ),
    writtenRange: check(
      'grading_protocol_written_score_range',
      sql`${table.writtenScore} IS NULL OR ${table.writtenScore} BETWEEN 0 AND 100`,
    ),
  }),
);

/** A marked check point on a protocol. */
export const gradingProtocolMarks = pgTable(
  'grading_protocol_mark',
  {
    protocolId: uuid('protocol_id')
      .notNull()
      .references(() => gradingProtocols.id, { onDelete: 'cascade' }),
    checkpointKey: text('checkpoint_key').notNull(),
    points: smallint('points').notNull().default(1),
    // The head examiner took the mark over from another examiner's protocol.
    copiedFromProtocolId: uuid('copied_from_protocol_id').references(
      (): AnyPgColumn => gradingProtocols.id,
      { onDelete: 'set null' },
    ),
    markedAt: timestamp('marked_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.protocolId, table.checkpointKey] }),
    pointsRange: check('grading_protocol_mark_points_range', sql`${table.points} BETWEEN 1 AND 2`),
  }),
);

export type DbGradingProtocol = typeof gradingProtocols.$inferSelect;
export type DbGradingProtocolMark = typeof gradingProtocolMarks.$inferSelect;
export type DbGradingCondition = typeof gradingConditions.$inferSelect;
export type DbGradingExaminer = typeof gradingExaminers.$inferSelect;
export type DbGradingEventExaminer = typeof gradingEventExaminers.$inferSelect;
