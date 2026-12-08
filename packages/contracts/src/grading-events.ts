import { z } from 'zod';

import { OrganisationTypeSchema } from './organisations.js';
import { VALIDATION_MESSAGES } from './validation-messages.js';

/**
 * Grading events: a club, national or international federation sets a date
 * to grade at, with the ranks that can be graded to there; taidokas enrol
 * themselves or are enrolled by an instructor or admin. Phase 1 of
 * docs/superpowers/plans/2026-12-08-grading-events.md (examiners, results
 * and conditions follow in later phases).
 */

const UUID_EXAMPLE = 'c5a1d6f0-9f3a-4b2c-8d4e-6f7a8b9c0d1e';
const ORG_EXAMPLE = '7b6e1a52-4c3d-4f8e-9a1b-2c3d4e5f6a7b';
const RANK_EXAMPLE = '1f2e3d4c-5b6a-4789-8a9b-0c1d2e3f4a5b';

export const GRADING_EVENT_STATUSES = ['draft', 'published', 'cancelled'] as const;
export const GradingEventStatusSchema = z.enum(GRADING_EVENT_STATUSES).meta({
  id: 'GradingEventStatus',
  description:
    '`draft`: only its organisers see it. `published`: visible, enrolment open until it closes. `cancelled`: no enrolment, kept for the record.',
});
export type GradingEventStatus = z.infer<typeof GradingEventStatusSchema>;

export const LocalisedNamesSchema = z
  .object({ nameEn: z.string(), nameSv: z.string(), nameFi: z.string() })
  .meta({ id: 'LocalisedNames', description: 'A name in English, Swedish and Finnish.' });
export type LocalisedNames = z.infer<typeof LocalisedNamesSchema>;

export const GradingOrganisationSchema = LocalisedNamesSchema.extend({
  id: z.uuid(),
  type: OrganisationTypeSchema,
}).meta({ id: 'GradingOrganisation', description: 'The club or federation organising a grading.' });
export type GradingOrganisation = z.infer<typeof GradingOrganisationSchema>;

export const GradingEventRankSchema = LocalisedNamesSchema.extend({
  id: z.uuid(),
  systemId: z.uuid(),
  level: z.number().int(),
  nameRomaji: z.string(),
}).meta({ id: 'GradingEventRank', description: 'A rank that can be graded to at the event.' });
export type GradingEventRank = z.infer<typeof GradingEventRankSchema>;

const RANK_SAMPLE = {
  id: RANK_EXAMPLE,
  systemId: UUID_EXAMPLE,
  level: 4,
  nameRomaji: 'San-kyu',
  nameEn: '3rd kyu',
  nameSv: '3:e kyu',
  nameFi: '3. kyu',
};

export const GradingEnrolmentSchema = z
  .object({
    id: z.uuid(),
    userId: z.string().nullable(),
    userName: z.string().nullable(),
    club: LocalisedNamesSchema.nullable(),
    rank: GradingEventRankSchema,
    enrolledByUserId: z.string().nullable(),
    enrolledAt: z.iso.datetime(),
    canWithdraw: z.boolean(),
  })
  .meta({
    id: 'GradingEnrolment',
    description:
      'An active enrolment. `userId` is null once the account is deleted. `canWithdraw` is whether the caller may withdraw it now.',
    example: {
      id: UUID_EXAMPLE,
      userId: 'u-1',
      userName: 'Aiko Tanaka',
      club: { nameEn: 'Stockholm Taido', nameSv: 'Stockholms Taido', nameFi: 'Tukholman Taido' },
      rank: RANK_SAMPLE,
      enrolledByUserId: 'u-1',
      enrolledAt: '2026-12-08T10:00:00.000Z',
      canWithdraw: true,
    },
  });
export type GradingEnrolment = z.infer<typeof GradingEnrolmentSchema>;

export const GradingEventSchema = z
  .object({
    id: z.uuid(),
    organisation: GradingOrganisationSchema,
    date: z.iso.date(),
    startsAt: z
      .string()
      .regex(/^\d{2}:\d{2}$/)
      .nullable(),
    location: z.string().nullable(),
    title: z.string().nullable(),
    notes: z.string().nullable(),
    enrolmentClosesOn: z.iso.date().nullable(),
    status: GradingEventStatusSchema,
    ranks: z.array(GradingEventRankSchema),
    /** Whether enrolment is open today (published, not closed, not in the past). */
    enrolmentOpen: z.boolean(),
    /** The caller's own active enrolment, if any. */
    myEnrolment: GradingEnrolmentSchema.nullable(),
    /** The rank after the caller's latest passed grading, when the event offers it. */
    suggestedRankId: z.uuid().nullable(),
    /** The caller may enrol themselves now (in scope, open, not yet enrolled). */
    canEnrolSelf: z.boolean(),
    /** The caller may enrol other taidokas (instructor or admin within the scope). */
    canEnrolOthers: z.boolean(),
    /** The caller may edit, publish, cancel or delete the event. */
    canManage: z.boolean(),
    enrolmentCount: z.number().int().nonnegative(),
  })
  .meta({
    id: 'GradingEvent',
    description:
      'A grading event as the caller sees it, with what the caller may do. Visible to every member when organised by a federation, to its members when organised by a club.',
    example: {
      id: UUID_EXAMPLE,
      organisation: {
        id: ORG_EXAMPLE,
        type: 'national_federation',
        nameEn: 'Swedish Taido Federation',
        nameSv: 'Svenska Taidoförbundet',
        nameFi: 'Ruotsin Taidoliitto',
      },
      date: '2027-03-14',
      startsAt: '10:00',
      location: 'Stockholm',
      title: 'Spring grading',
      notes: null,
      enrolmentClosesOn: '2027-03-01',
      status: 'published',
      ranks: [RANK_SAMPLE],
      enrolmentOpen: true,
      myEnrolment: null,
      suggestedRankId: RANK_EXAMPLE,
      canEnrolSelf: true,
      canEnrolOthers: false,
      canManage: false,
      enrolmentCount: 12,
    },
  });
export type GradingEvent = z.infer<typeof GradingEventSchema>;

export const GradingEventDetailSchema = GradingEventSchema.extend({
  /** The enrolments the caller may see: all for organisers, else their own and their clubs' members. */
  enrolments: z.array(GradingEnrolmentSchema),
}).meta({
  id: 'GradingEventDetail',
  description: 'A grading event with the enrolments the caller may see.',
});
export type GradingEventDetail = z.infer<typeof GradingEventDetailSchema>;

export const ListGradingEventsQuerySchema = z
  .object({
    when: z.enum(['upcoming', 'past']).default('upcoming'),
  })
  .meta({
    id: 'ListGradingEventsQuery',
    description:
      'Upcoming (today and later, soonest first) or past (newest first) events the caller can see.',
  });
export type ListGradingEventsQuery = z.infer<typeof ListGradingEventsQuerySchema>;

export const NextGradingEventResponseSchema = z
  .object({ event: GradingEventSchema.nullable() })
  .meta({
    id: 'NextGradingEventResponse',
    description:
      'The next published event the caller can see, for the dashboard card; null when there is none.',
  });
export type NextGradingEventResponse = z.infer<typeof NextGradingEventResponseSchema>;

const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, VALIDATION_MESSAGES.timeFormat);

export const SaveGradingEventSchema = z
  .object({
    organisationId: z.uuid(),
    date: z.iso.date(),
    startsAt: timeSchema.nullable().optional(),
    location: z.string().trim().max(200).nullable().optional(),
    title: z.string().trim().max(200).nullable().optional(),
    notes: z.string().trim().max(4000).nullable().optional(),
    enrolmentClosesOn: z.iso.date().nullable().optional(),
    status: GradingEventStatusSchema.default('draft'),
    rankIds: z.array(z.uuid()).min(1).max(100),
  })
  .refine((v) => !v.enrolmentClosesOn || v.enrolmentClosesOn <= v.date, {
    path: ['enrolmentClosesOn'],
    message: VALIDATION_MESSAGES.enrolmentClosesAfterGrading,
  })
  .meta({
    id: 'SaveGradingEventInput',
    description:
      'Create or replace a grading event. The ranks must belong to the ladder of the organisation (or its nearest ancestor with its own ranks, else the global ladder).',
  });
export type SaveGradingEventInput = z.infer<typeof SaveGradingEventSchema>;

export const CreateGradingEnrolmentSchema = z
  .object({
    /** Omit to enrol yourself. */
    userId: z.string().min(1).optional(),
    rankId: z.uuid(),
  })
  .meta({
    id: 'CreateGradingEnrolmentInput',
    description:
      'Enrol yourself (no `userId`) or another taidoka in a grading event, to one of its ranks.',
  });
export type CreateGradingEnrolmentInput = z.infer<typeof CreateGradingEnrolmentSchema>;

export const GradingEnrolmentCandidateSchema = z
  .object({
    userId: z.string(),
    name: z.string().nullable(),
    email: z.string(),
    club: LocalisedNamesSchema.nullable(),
    suggestedRankId: z.uuid().nullable(),
    enrolled: z.boolean(),
  })
  .meta({
    id: 'GradingEnrolmentCandidate',
    description: 'A taidoka the caller may enrol in the event.',
  });
export type GradingEnrolmentCandidate = z.infer<typeof GradingEnrolmentCandidateSchema>;

export const GradingEventOrganiserOptionSchema = GradingOrganisationSchema.extend({
  ranks: z.array(GradingEventRankSchema),
}).meta({
  id: 'GradingEventOrganiserOption',
  description: 'An organisation the caller may create events for, with the ranks of its ladder.',
});
export type GradingEventOrganiserOption = z.infer<typeof GradingEventOrganiserOptionSchema>;

export const GradingEventsOpenApiRegistry = {
  LocalisedNames: LocalisedNamesSchema,
  GradingOrganisation: GradingOrganisationSchema,
  GradingEventStatus: GradingEventStatusSchema,
  GradingEventRank: GradingEventRankSchema,
  GradingEnrolment: GradingEnrolmentSchema,
  GradingEvent: GradingEventSchema,
  GradingEventDetail: GradingEventDetailSchema,
  ListGradingEventsQuery: ListGradingEventsQuerySchema,
  NextGradingEventResponse: NextGradingEventResponseSchema,
  SaveGradingEventInput: SaveGradingEventSchema,
  CreateGradingEnrolmentInput: CreateGradingEnrolmentSchema,
  GradingEnrolmentCandidate: GradingEnrolmentCandidateSchema,
  GradingEventOrganiserOption: GradingEventOrganiserOptionSchema,
} as const;
