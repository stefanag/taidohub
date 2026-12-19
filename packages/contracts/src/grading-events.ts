import { z } from 'zod';

import { ChecklistFormSchema, GradingThresholdsSchema } from './grading-checklists.js';
import { LegalLocaleSchema, PublishedLegalDocumentSchema } from './legal-documents.js';
import { OrganisationTypeSchema } from './organisations.js';
import { VALIDATION_MESSAGES } from './validation-messages.js';

/**
 * Grading events: a club, national or international federation sets a date
 * to grade at, with the ranks that can be graded to there; taidokas enrol
 * themselves or are enrolled by an instructor or admin; the event's examiners
 * report each result, and a pass is registered as a verified grading at once.
 * A conditional pass carries a condition with a deadline, which an examiner
 * later resolves. Phases 1–3 of docs/superpowers/plans/2026-12-08-grading-events.md
 * (the federation reports follow).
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

export const GRADING_RESULTS = ['fail', 'pass', 'conditional_pass'] as const;
export const GradingResultSchema = z.enum(GRADING_RESULTS).meta({
  id: 'GradingResult',
  description:
    'A reported result. `pass` registers the rank on the taidoka as verified; `fail` is kept only in the grading; `conditional_pass` comes with a condition, and registers the rank once the condition is fulfilled.',
});
export type GradingResult = z.infer<typeof GradingResultSchema>;

export const GRADING_CONDITION_STATUSES = ['active', 'fulfilled', 'not_fulfilled'] as const;
export const GradingConditionStatusSchema = z.enum(GRADING_CONDITION_STATUSES).meta({
  id: 'GradingConditionStatus',
  description:
    '`active` until an examiner resolves it; `fulfilled` registered the rank; `not_fulfilled` leaves the grading failed.',
});
export type GradingConditionStatus = z.infer<typeof GradingConditionStatusSchema>;

export const GradingConditionSchema = z
  .object({
    id: z.uuid(),
    description: z.string(),
    deadline: z.iso.date(),
    status: GradingConditionStatusSchema,
    responsibleExaminerName: z.string().nullable(),
    resolvedAt: z.iso.datetime().nullable(),
    resolvedByName: z.string().nullable(),
    resolutionNote: z.string().nullable(),
    /** The caller may resolve it now: its responsible examiner, or another examiner of the grading whose cap reaches the rank. */
    canResolve: z.boolean(),
  })
  .meta({
    id: 'GradingCondition',
    description:
      'The condition of a conditional pass: what the taidoka must still show or redo, and by when. Stays active after the deadline until resolved.',
    example: {
      id: '0d9c8b7a-6f5e-4d3c-8b2a-1f0e9d8c7b6a',
      description: 'Redo the second kata in front of the head instructor.',
      deadline: '2027-04-30',
      status: 'active',
      responsibleExaminerName: 'Kenji Sato',
      resolvedAt: null,
      resolvedByName: null,
      resolutionNote: null,
      canResolve: true,
    },
  });
export type GradingCondition = z.infer<typeof GradingConditionSchema>;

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
    result: GradingResultSchema.nullable(),
    score: z.number().int().nullable(),
    resultAt: z.iso.datetime().nullable(),
    /** The examiner who reported the result, as named when it was reported. */
    resultByName: z.string().nullable(),
    /** The caller may report (or, having reported it, correct) the result now. */
    canReport: z.boolean(),
    /** Enrolled through the grading's shared link, without an account (`userId` is null). */
    isGuest: z.boolean(),
    /** The condition of a conditional pass. */
    condition: GradingConditionSchema.nullable(),
    /**
     * The rank a two-step pass would also register: the rank after the one
     * graded for, when the taidoka may pass two steps (a mon grade, or a kyu
     * grade up to 3 kyu, held before the grading and allowing it). Null
     * otherwise.
     */
    twoStepRank: GradingEventRankSchema.nullable(),
    /** The examiner passed the taidoka two steps: `twoStepRank` was registered too. */
    twoSteps: z.boolean(),
    /**
     * The head examiner's approved grading protocol, the basis for the result
     * (plan 2026-12-10-grading-protocols): its technical and written scores.
     */
    approvedProtocol: z
      .object({
        id: z.uuid(),
        technicalScore: z.number().int().min(0).max(100),
        writtenScore: z.number().int().min(0).max(100).nullable(),
      })
      .nullable(),
  })
  .meta({
    id: 'GradingEnrolment',
    description:
      'An active enrolment and its result. `userId` is null once the account is deleted. `canWithdraw` is whether the caller may withdraw it now.',
    example: {
      id: UUID_EXAMPLE,
      userId: 'u-1',
      userName: 'Aiko Tanaka',
      club: { nameEn: 'Stockholm Taido', nameSv: 'Stockholms Taido', nameFi: 'Tukholman Taido' },
      rank: RANK_SAMPLE,
      enrolledByUserId: 'u-1',
      enrolledAt: '2026-12-08T10:00:00.000Z',
      canWithdraw: false,
      result: 'pass',
      score: 82,
      resultAt: '2027-03-14T15:00:00.000Z',
      resultByName: 'Kenji Sato',
      canReport: false,
      condition: null,
      twoStepRank: null,
      twoSteps: false,
      isGuest: false,
      approvedProtocol: null,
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
    /** The offered ranks the caller already holds, or that are below one they hold; they can't enrol to these. */
    heldRankIds: z.array(z.uuid()),
    /** The caller may enrol themselves now (in scope, open, not yet enrolled, a rank left they don't hold). */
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
      heldRankIds: [],
      canEnrolSelf: true,
      canEnrolOthers: false,
      canManage: false,
      enrolmentCount: 12,
    },
  });
export type GradingEvent = z.infer<typeof GradingEventSchema>;

export const GradingEventExaminerSchema = z
  .object({
    userId: z.string(),
    name: z.string().nullable(),
    isHead: z.boolean(),
  })
  .meta({ id: 'GradingEventExaminer', description: 'An examiner at a grading event.' });
export type GradingEventExaminer = z.infer<typeof GradingEventExaminerSchema>;

export const GradingEventDetailSchema = GradingEventSchema.extend({
  /** The enrolments the caller may see: all for organisers and examiners, else their own and their clubs' members. */
  enrolments: z.array(GradingEnrolmentSchema),
  examiners: z.array(GradingEventExaminerSchema),
  /** The caller examines at this event. */
  isExaminer: z.boolean(),
  /** The score thresholds behind the suggested result: the organiser's nearest federation's, else STF's. */
  gradingThresholds: GradingThresholdsSchema,
  /**
   * The code of the shared guest-enrolment link, for those who manage the event; null when the link
   * is off or the caller does not manage the event.
   */
  guestLinkToken: z.string().nullable(),
  /** Guest applications waiting for an examiner's approval; null unless the caller examines or manages the event. */
  pendingGuestApplications: z.number().int().nonnegative().nullable(),
}).meta({
  id: 'GradingEventDetail',
  description: 'A grading event with its examiners and the enrolments the caller may see.',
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
    /** The offered ranks this taidoka already holds, or that are below one they hold; they can't be enrolled to these. */
    heldRankIds: z.array(z.uuid()),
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

export const SetGradingEventExaminersSchema = z
  .object({
    examiners: z
      .array(z.object({ userId: z.string().min(1), isHead: z.boolean().default(false) }))
      .max(30),
  })
  .refine((v) => new Set(v.examiners.map((e) => e.userId)).size === v.examiners.length, {
    path: ['examiners'],
    message: VALIDATION_MESSAGES.duplicateExaminer,
  })
  .refine((v) => v.examiners.filter((e) => e.isHead).length <= 1, {
    path: ['examiners'],
    message: VALIDATION_MESSAGES.oneHeadExaminer,
  })
  .meta({
    id: 'SetGradingEventExaminersInput',
    description:
      "Replace the event's examiners. Each must hold an active appointment from the event's organisation or a federation above it (an international appointment covers every event). At most one head examiner.",
  });
export type SetGradingEventExaminersInput = z.infer<typeof SetGradingEventExaminersSchema>;

export const ReportGradingResultSchema = z
  .object({
    result: GradingResultSchema,
    /** The examination score, 0–100, when the grading gives one. */
    score: z.number().int().min(0).max(100).nullable().optional(),
    /**
     * A pass two steps: also registers the enrolment's `twoStepRank`. Needs a
     * score that reaches the federation's two-step threshold.
     */
    twoSteps: z.boolean().optional(),
    /** Required for `conditional_pass`, ignored otherwise. */
    condition: z
      .object({
        description: z.string().trim().min(1).max(2000),
        deadline: z.iso.date(),
      })
      .optional(),
  })
  .refine((v) => v.result !== 'conditional_pass' || v.condition !== undefined, {
    path: ['condition'],
    message: VALIDATION_MESSAGES.conditionRequired,
  })
  .refine((v) => !v.twoSteps || v.result === 'pass', {
    path: ['twoSteps'],
    message: VALIDATION_MESSAGES.twoStepsPassOnly,
  })
  .meta({
    id: 'ReportGradingResultInput',
    description:
      "Report or correct an enrolment's result. A pass registers the rank on the taidoka as a verified grading on the grading date, with the reporting examiner as verifier; correcting a pass removes that grading again. A conditional pass needs the condition (what to show or redo, and a deadline on or after the grading date), which the reporting examiner follows up. A result whose condition is resolved can't be changed.",
  });
export type ReportGradingResultInput = z.infer<typeof ReportGradingResultSchema>;

export const GradingExaminerAppointmentSchema = z
  .object({
    id: z.uuid(),
    organisation: GradingOrganisationSchema,
    userId: z.string(),
    name: z.string().nullable(),
    email: z.string(),
    /** The highest rank the examiner may grade to; every rank before it on the ladder is covered too. */
    maxRank: GradingEventRankSchema,
    appointedAt: z.iso.datetime(),
    appointedByName: z.string().nullable(),
  })
  .meta({
    id: 'GradingExaminerAppointment',
    description: "An active appointment in a federation's examiner register.",
  });
export type GradingExaminerAppointment = z.infer<typeof GradingExaminerAppointmentSchema>;

export const ListGradingExaminersQuerySchema = z
  .object({ organisationId: z.uuid() })
  .meta({ id: 'ListGradingExaminersQuery', description: "A federation's examiner register." });
export type ListGradingExaminersQuery = z.infer<typeof ListGradingExaminersQuerySchema>;

export const AppointGradingExaminerSchema = z
  .object({
    organisationId: z.uuid(),
    userId: z.string().min(1),
    maxRankId: z.uuid(),
  })
  .meta({
    id: 'AppointGradingExaminerInput',
    description:
      "Appoint an examiner, or change an examiner's cap (the active appointment is replaced). The organisation must be a national or international federation; the cap a rank of its ladder.",
  });
export type AppointGradingExaminerInput = z.infer<typeof AppointGradingExaminerSchema>;

export const GradingExaminerCandidateSchema = z
  .object({
    userId: z.string(),
    name: z.string().nullable(),
    email: z.string(),
    /** The rank on the member's latest passed grading, to prefill the cap. */
    latestRankId: z.uuid().nullable(),
  })
  .meta({
    id: 'GradingExaminerCandidate',
    description: 'A member of the federation or one of its clubs who can be appointed.',
  });
export type GradingExaminerCandidate = z.infer<typeof GradingExaminerCandidateSchema>;

export const GradingEventExaminerCandidateSchema = z
  .object({
    userId: z.string(),
    name: z.string().nullable(),
    maxRank: GradingEventRankSchema,
    federation: GradingOrganisationSchema,
  })
  .meta({
    id: 'GradingEventExaminerCandidate',
    description: 'An appointed examiner whose appointment covers the event.',
  });
export type GradingEventExaminerCandidate = z.infer<typeof GradingEventExaminerCandidateSchema>;

export const ResolveGradingConditionSchema = z
  .object({
    outcome: z.enum(['fulfilled', 'not_fulfilled']),
    note: z.string().trim().max(2000).nullable().optional(),
  })
  .meta({
    id: 'ResolveGradingConditionInput',
    description:
      'Resolve a condition. Fulfilled registers the rank as a verified grading dated the grading day, with the resolving examiner as verifier; not fulfilled leaves the grading failed.',
  });
export type ResolveGradingConditionInput = z.infer<typeof ResolveGradingConditionSchema>;

export const ListGradingConditionsQuerySchema = z
  .object({ scope: z.enum(['responsible', 'own']).default('responsible') })
  .meta({
    id: 'ListGradingConditionsQuery',
    description:
      '`responsible`: the active conditions the caller follows up as examiner. `own`: the caller’s own active conditions as taidoka.',
  });
export type ListGradingConditionsQuery = z.infer<typeof ListGradingConditionsQuerySchema>;

export const GradingConditionListItemSchema = z
  .object({
    condition: GradingConditionSchema,
    enrolmentId: z.uuid(),
    taidokaName: z.string().nullable(),
    rank: GradingEventRankSchema,
    event: z.object({
      id: z.uuid(),
      date: z.iso.date(),
      title: z.string().nullable(),
      organisation: GradingOrganisationSchema,
    }),
  })
  .meta({
    id: 'GradingConditionListItem',
    description: 'An active condition with its taidoka, rank and grading, soonest deadline first.',
  });
export type GradingConditionListItem = z.infer<typeof GradingConditionListItemSchema>;

export const GradingResultExportSchema = z
  .object({
    enrolmentId: z.uuid(),
    event: z.object({
      id: z.uuid(),
      date: z.iso.date(),
      title: z.string().nullable(),
      location: z.string().nullable(),
      organisation: GradingOrganisationSchema,
    }),
    rank: GradingEventRankSchema,
    enrolledAt: z.iso.datetime(),
    withdrawnAt: z.iso.datetime().nullable(),
    result: GradingResultSchema.nullable(),
    score: z.number().int().nullable(),
    resultAt: z.iso.datetime().nullable(),
    examinerName: z.string().nullable(),
    /** What was recorded about the taidoka when the result was reported, for the federation reports. */
    recorded: z.object({
      firstName: z.string().nullable(),
      lastName: z.string().nullable(),
      name: z.string().nullable(),
      dateOfBirth: z.iso.date().nullable(),
      sex: z.string().nullable(),
      club: z.string().nullable(),
      appliedGrade: z.string().nullable(),
      resultGrade: z.string().nullable(),
    }),
    condition: z
      .object({
        description: z.string(),
        deadline: z.iso.date(),
        status: GradingConditionStatusSchema,
        resolvedAt: z.iso.datetime().nullable(),
        resolutionNote: z.string().nullable(),
      })
      .nullable(),
    /** The approved grading protocol of the enrolment, when there is one. */
    protocol: z
      .object({
        form: ChecklistFormSchema,
        formVersion: z.string(),
        examinerName: z.string(),
        technicalScore: z.number().int().min(0).max(100),
        writtenScore: z.number().int().min(0).max(100).nullable(),
        /** The marked check points, by key, with the points each took. */
        marks: z.array(z.object({ checkpointKey: z.string(), points: z.number().int() })),
        /** Notes per item or section key. */
        notes: z.record(z.string(), z.string()),
        goodPoints: z.string().nullable(),
        badPoints: z.string().nullable(),
        generalComment: z.string().nullable(),
        approvedAt: z.iso.datetime(),
      })
      .nullable(),
  })
  .meta({
    id: 'GradingResultExport',
    description:
      "One of the user's own grading enrolments, withdrawn ones included, with its result, condition and what was recorded about them for the federation reports.",
  });
export type GradingResultExport = z.infer<typeof GradingResultExportSchema>;

/** The columns of the federations' grading report, in their order. */
export const GRADING_REPORT_COLUMNS = [
  'FirstName',
  'LastName',
  'DateOfBirth',
  'Sex',
  'AppliedGrade',
  'Score',
  'ResultGrade',
  'Club',
  'SbkId',
  'Location',
  'Date',
] as const;

export const GradingReportRowSchema = z
  .object({
    enrolmentId: z.uuid(),
    eventId: z.uuid(),
    firstName: z.string().nullable(),
    lastName: z.string().nullable(),
    /** `YYYY-MM-DD`. */
    dateOfBirth: z.iso.date().nullable(),
    sex: z.enum(['F', 'M', 'X']).nullable(),
    /** The grade held before the grading, e.g. "6 Kyu". */
    appliedGrade: z.string().nullable(),
    score: z.number().int().nullable(),
    /** The grade passed to, e.g. "5 Kyu". */
    resultGrade: z.string(),
    club: z.string().nullable(),
    /** The club's SB&K number (Svenska Budo & Kampsportsförbundet), for Swedish clubs; as it is now. */
    sbkId: z.string().nullable(),
    location: z.string().nullable(),
    /** The grading date, `YYYY-MM-DD`. */
    date: z.iso.date(),
  })
  .meta({
    id: 'GradingReportRow',
    description:
      'One passed grading (a pass, or a conditional pass whose condition was fulfilled) as the federations report it. Names, birth date, sex, club and grades are as they were when the result was reported; the club’s SB&K number is its current one.',
    example: {
      enrolmentId: UUID_EXAMPLE,
      eventId: UUID_EXAMPLE,
      firstName: 'Aiko',
      lastName: 'Tanaka',
      dateOfBirth: '2010-05-17',
      sex: 'F',
      appliedGrade: '6 Kyu',
      score: 82,
      resultGrade: '5 Kyu',
      club: 'Stockholm Taido',
      sbkId: '12345',
      location: 'Stockholm',
      date: '2027-03-14',
    },
  });
export type GradingReportRow = z.infer<typeof GradingReportRowSchema>;

export const GradingReportQuerySchema = z
  .object({
    organisationId: z.uuid(),
    from: z.iso.date(),
    to: z.iso.date(),
    /** Also the gradings of the organisations below it (a federation's clubs). Default true. */
    includeDescendants: z
      .enum(['true', 'false'])
      .default('true')
      .transform((v) => v === 'true'),
  })
  .refine((v) => v.from <= v.to, { path: ['to'], message: VALIDATION_MESSAGES.periodOrder })
  .meta({
    id: 'GradingReportQuery',
    description:
      'Passed gradings organised by the organisation (and, by default, those below it) with grading dates from–to, inclusive.',
  });
export type GradingReportQuery = z.infer<typeof GradingReportQuerySchema>;

// ---------------------------------------------------------------------------
// Guest enrolment through a shared link
// (docs/superpowers/plans/2026-12-19-guest-grading-enrolment.md)
// ---------------------------------------------------------------------------

/** The youngest a taidoka may be to enrol themselves through the shared link. */
export const GUEST_ENROLMENT_MIN_AGE = 13;

const GUEST_EVENT_SAMPLE = {
  id: UUID_EXAMPLE,
  title: 'Spring grading',
  date: '2027-03-14',
  startsAt: '10:00',
  location: 'Stockholm',
  organiser: { nameEn: 'Stockholm Taido', nameSv: 'Stockholm Taido', nameFi: 'Stockholm Taido' },
};

export const GradingGuestEventSchema = z
  .object({
    id: z.uuid(),
    title: z.string().nullable(),
    date: z.iso.date(),
    startsAt: z
      .string()
      .regex(/^\d{2}:\d{2}$/)
      .nullable(),
    location: z.string().nullable(),
    organiser: LocalisedNamesSchema,
  })
  .meta({ id: 'GradingGuestEvent', description: 'A grading as a guest sees it.' });

export const GradingGuestClubSchema = LocalisedNamesSchema.extend({ id: z.uuid() }).meta({
  id: 'GradingGuestClub',
  description: 'A club in the grading’s scope that a guest can belong to.',
});

export const GradingGuestFormSchema = z
  .object({
    event: GradingGuestEventSchema,
    /** The ranks graded to at the event. */
    ranks: z.array(GradingEventRankSchema),
    /** The ranks of the same ladders, lowest first, to say which one the taidoka holds now. */
    ladder: z.array(GradingEventRankSchema),
    clubs: z.array(GradingGuestClubSchema),
    enrolmentClosesOn: z.iso.date().nullable(),
    /** The platform’s privacy notice the guest is shown, when one is published. */
    privacy: PublishedLegalDocumentSchema.nullable(),
  })
  .meta({
    id: 'GradingGuestForm',
    description:
      'What the shared guest-enrolment link shows: the grading, its ranks, the clubs in its scope and the privacy notice.',
  });
export type GradingGuestForm = z.infer<typeof GradingGuestFormSchema>;

export const GradingGuestSexSchema = z.enum(['F', 'M', 'X']);

export const GradingGuestApplicationInputSchema = z
  .object({
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(100),
    birthDate: z.iso.date(),
    sex: GradingGuestSexSchema,
    clubId: z.uuid(),
    /** The rank held now; null when none. */
    heldRankId: z.uuid().nullable(),
    rankId: z.uuid(),
    email: z.email().max(254),
    locale: LegalLocaleSchema,
    /** The privacy notice version shown, when one was. */
    privacyVersionId: z.uuid().nullable(),
  })
  .meta({
    id: 'GradingGuestApplicationInput',
    description: 'A guest’s enrolment, as everything the federation report needs about them.',
    example: {
      firstName: 'Aiko',
      lastName: 'Tanaka',
      birthDate: '2010-05-17',
      sex: 'F',
      clubId: ORG_EXAMPLE,
      heldRankId: RANK_EXAMPLE,
      rankId: RANK_EXAMPLE,
      email: 'aiko@example.com',
      locale: 'sv',
      privacyVersionId: null,
    },
  });
export type GradingGuestApplicationInput = z.infer<typeof GradingGuestApplicationInputSchema>;

export const GradingGuestApplyResponseSchema = z
  .object({ status: z.literal('confirmation_sent') })
  .meta({
    id: 'GradingGuestApplyResponse',
    description:
      'The same answer whether or not the address already has an application: a confirmation link is mailed when it does not.',
  });
export type GradingGuestApplyResponse = z.infer<typeof GradingGuestApplyResponseSchema>;

export const GradingGuestTokenSchema = z
  .object({ token: z.string().min(20).max(200) })
  .meta({ id: 'GradingGuestToken', description: 'A confirmation token from the guest’s email.' });
export type GradingGuestTokenInput = z.infer<typeof GradingGuestTokenSchema>;

export const GradingGuestStatusSchema = z
  .enum(['unconfirmed', 'pending', 'approved', 'declined', 'withdrawn'])
  .meta({
    id: 'GradingGuestStatus',
    description:
      'unconfirmed: the email is not confirmed; pending: waiting for an examiner; approved: on the grading’s list; declined or withdrawn: not.',
  });
export type GradingGuestStatus = z.infer<typeof GradingGuestStatusSchema>;

export const GradingGuestApplicationViewSchema = z
  .object({
    id: z.uuid(),
    status: GradingGuestStatusSchema,
    event: GradingGuestEventSchema,
    rank: GradingEventRankSchema,
    firstName: z.string(),
    lastName: z.string(),
    /** The guest may still withdraw (not withdrawn or declined, before the grading day). */
    canWithdraw: z.boolean(),
  })
  .meta({
    id: 'GradingGuestApplicationView',
    description: 'A guest’s own application, as the links in their emails show it.',
    example: {
      id: UUID_EXAMPLE,
      status: 'pending',
      event: GUEST_EVENT_SAMPLE,
      rank: RANK_SAMPLE,
      firstName: 'Aiko',
      lastName: 'Tanaka',
      canWithdraw: true,
    },
  });
export type GradingGuestApplicationView = z.infer<typeof GradingGuestApplicationViewSchema>;

export const GradingGuestApplicationSchema = z
  .object({
    id: z.uuid(),
    status: GradingGuestStatusSchema,
    firstName: z.string(),
    lastName: z.string(),
    birthDate: z.iso.date(),
    sex: GradingGuestSexSchema,
    club: GradingGuestClubSchema.nullable(),
    heldRank: GradingEventRankSchema.nullable(),
    rank: GradingEventRankSchema,
    /** Null once erased, 12 months after the grading. */
    email: z.string().nullable(),
    createdAt: z.iso.datetime(),
    confirmedAt: z.iso.datetime().nullable(),
    decidedAt: z.iso.datetime().nullable(),
    decidedByName: z.string().nullable(),
    enrolmentId: z.uuid().nullable(),
    /** The last result mail could not be sent; an examiner can send it again. */
    resultMailFailed: z.boolean(),
  })
  .meta({
    id: 'GradingGuestApplication',
    description:
      'A guest application as the grading’s examiners see it. Unconfirmed ones are not listed.',
  });
export type GradingGuestApplication = z.infer<typeof GradingGuestApplicationSchema>;

export const GradingGuestLinkSchema = z.object({ token: z.string().nullable() }).meta({
  id: 'GradingGuestLink',
  description:
    'The code of the grading’s shared guest-enrolment link (`/grading-guest/<token>`); null when off.',
});
export type GradingGuestLink = z.infer<typeof GradingGuestLinkSchema>;

export const GuestGradingClaimSchema = z
  .object({
    applicationId: z.uuid(),
    event: GradingGuestEventSchema,
    rank: GradingEventRankSchema,
    result: GradingResultSchema.nullable(),
    /** A pass the claim registers in the rank history (a fulfilled condition counts). */
    passed: z.boolean(),
  })
  .meta({
    id: 'GuestGradingClaim',
    description:
      'A grading the caller was enrolled in as a guest with their verified email, which they can attach to their account.',
  });
export type GuestGradingClaim = z.infer<typeof GuestGradingClaimSchema>;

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
  GradingResult: GradingResultSchema,
  GradingEventExaminer: GradingEventExaminerSchema,
  SetGradingEventExaminersInput: SetGradingEventExaminersSchema,
  ReportGradingResultInput: ReportGradingResultSchema,
  GradingExaminerAppointment: GradingExaminerAppointmentSchema,
  ListGradingExaminersQuery: ListGradingExaminersQuerySchema,
  AppointGradingExaminerInput: AppointGradingExaminerSchema,
  GradingExaminerCandidate: GradingExaminerCandidateSchema,
  GradingEventExaminerCandidate: GradingEventExaminerCandidateSchema,
  GradingConditionStatus: GradingConditionStatusSchema,
  GradingCondition: GradingConditionSchema,
  ResolveGradingConditionInput: ResolveGradingConditionSchema,
  ListGradingConditionsQuery: ListGradingConditionsQuerySchema,
  GradingConditionListItem: GradingConditionListItemSchema,
  GradingReportRow: GradingReportRowSchema,
  GradingResultExport: GradingResultExportSchema,
  GradingReportQuery: GradingReportQuerySchema,
  GradingGuestEvent: GradingGuestEventSchema,
  GradingGuestClub: GradingGuestClubSchema,
  GradingGuestForm: GradingGuestFormSchema,
  GradingGuestApplicationInput: GradingGuestApplicationInputSchema,
  GradingGuestApplyResponse: GradingGuestApplyResponseSchema,
  GradingGuestToken: GradingGuestTokenSchema,
  GradingGuestStatus: GradingGuestStatusSchema,
  GradingGuestApplicationView: GradingGuestApplicationViewSchema,
  GradingGuestApplication: GradingGuestApplicationSchema,
  GradingGuestLink: GradingGuestLinkSchema,
  GuestGradingClaim: GuestGradingClaimSchema,
} as const;
