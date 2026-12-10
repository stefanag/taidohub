import { ChecklistFormSchema } from './grading-checklists.js';
import { GradingEventRankSchema, LocalisedNamesSchema } from './grading-events.js';
import { z } from './zod-openapi.js';

/**
 * Grading protocols: an examiner's record of a grading on the Taido Hon'in
 * checklist (docs/superpowers/plans/2026-12-10-grading-protocols.md). Each
 * examiner of a grading keeps their own protocol per enrolment; every
 * protocol at an enrolment uses the enrolment's checklist form. A protocol is
 * optional: a result can still be reported with only a score.
 */

const UUID_EXAMPLE = '7d3a2e0e-2e8c-4b7a-9a6e-1f9d1e54b8f5';

export const ProtocolScoreSchema = z
  .object({
    /** 100 minus the points taken, never below 0. */
    technical: z.number().int().min(0).max(100),
    /** How many check points are marked. */
    faults: z.number().int().min(0),
    /** Points taken per section key. */
    bySection: z.record(z.string(), z.number().int().min(0)),
  })
  .meta({
    id: 'ProtocolScore',
    description: 'The technical score of a protocol, worked out from its marks.',
    example: { technical: 96, faults: 4, bySection: { kiso: 2, kihon: 1, hokei: 1, sotai: 0 } },
  });
export type ProtocolScore = z.infer<typeof ProtocolScoreSchema>;

export const ProtocolMarkSchema = z
  .object({
    checkpointKey: z.string(),
    /** 1, or up to 2 on the -mei breathing methods. */
    points: z.number().int().min(1).max(2),
    /** The head examiner took the mark over from this protocol. */
    copiedFromProtocolId: z.uuid().nullable(),
  })
  .meta({ id: 'ProtocolMark', description: 'A marked check point on a protocol.' });
export type ProtocolMark = z.infer<typeof ProtocolMarkSchema>;

const NOTE = z.string().trim().max(2000);
const LONG_TEXT = z.string().trim().max(4000);

export const GradingProtocolSchema = z
  .object({
    id: z.uuid(),
    enrolmentId: z.uuid(),
    /** Null once the examiner's account is deleted. */
    examinerUserId: z.string().nullable(),
    examinerName: z.string(),
    /** The examiner was the grading's head examiner. */
    isHead: z.boolean(),
    marks: z.array(ProtocolMarkSchema),
    score: ProtocolScoreSchema,
    /** Notes per item or section key. */
    notes: z.record(z.string(), z.string()),
    goodPoints: z.string().nullable(),
    badPoints: z.string().nullable(),
    generalComment: z.string().nullable(),
    /** The written exam score, 0–100, when the grading has one. */
    writtenScore: z.number().int().min(0).max(100).nullable(),
    /** The examiner marked it done; it no longer changes. */
    lockedAt: z.iso.datetime().nullable(),
    /** The head examiner approved it as the basis for the result. */
    approvedAt: z.iso.datetime().nullable(),
    /** The caller may change it now: its examiner, while it is not locked. */
    canEdit: z.boolean(),
    updatedAt: z.iso.datetime(),
  })
  .meta({
    id: 'GradingProtocol',
    description: "One examiner's protocol of one enrolment.",
    example: {
      id: UUID_EXAMPLE,
      enrolmentId: UUID_EXAMPLE,
      examinerUserId: 'u-1',
      examinerName: 'Kenji Sato',
      isHead: true,
      marks: [{ checkpointKey: 'kiso.rei.shui', points: 1, copiedFromProtocolId: null }],
      score: { technical: 99, faults: 1, bySection: { kiso: 1, kihon: 0, hokei: 0, sotai: 0 } },
      notes: { 'kiso.rei': 'Hands drift forward in the bow.' },
      goodPoints: 'Strong kiai.',
      badPoints: null,
      generalComment: null,
      writtenScore: null,
      lockedAt: null,
      approvedAt: null,
      canEdit: true,
      updatedAt: '2027-03-14T15:00:00.000Z',
    },
  });
export type GradingProtocol = z.infer<typeof GradingProtocolSchema>;

export const GradingProtocolsResponseSchema = z
  .object({
    enrolmentId: z.uuid(),
    eventId: z.uuid(),
    /** The grading day. */
    date: z.iso.date(),
    userName: z.string().nullable(),
    club: LocalisedNamesSchema.nullable(),
    /** The grade held before the grading, when there is one. */
    heldRank: GradingEventRankSchema.nullable(),
    /** The rank graded for. */
    rank: GradingEventRankSchema,
    /** The checklist every protocol of this enrolment uses. */
    form: ChecklistFormSchema,
    formVersion: z.string(),
    /** The caller may record a protocol of this enrolment (or already does). */
    canRecord: z.boolean(),
    /** The caller may change the form: the head examiner, while no protocol has a mark. */
    canChangeForm: z.boolean(),
    /** The caller is the head examiner (or an examiner of a grading without one). */
    isHead: z.boolean(),
    /** The caller may approve their protocol as the basis for the result. */
    canApprove: z.boolean(),
    /** The approved protocol, once the head examiner approved one. */
    approvedProtocolId: z.uuid().nullable(),
    /** The protocols the caller may read; the caller's own first. */
    protocols: z.array(GradingProtocolSchema),
  })
  .meta({
    id: 'GradingProtocolsResponse',
    description:
      "An enrolment's protocols as the caller may see them: examiners and organisers see every protocol, the taidoka only the approved one.",
  });
export type GradingProtocolsResponse = z.infer<typeof GradingProtocolsResponseSchema>;

export const SetProtocolFormSchema = z.object({ form: ChecklistFormSchema }).meta({
  id: 'SetProtocolFormInput',
  description: 'Choose the checklist of an enrolment, while no protocol of it has a mark.',
});
export type SetProtocolFormInput = z.infer<typeof SetProtocolFormSchema>;

export const MarkCheckpointSchema = z
  .object({
    points: z.number().int().min(1).max(2).default(1),
    /** Another protocol of the same enrolment the head examiner takes the mark over from. */
    copiedFrom: z.uuid().optional(),
  })
  .meta({
    id: 'MarkCheckpointInput',
    description: 'Mark a check point: 1 point, or 2 on a -mei breathing method.',
  });
export type MarkCheckpointInput = z.infer<typeof MarkCheckpointSchema>;

export const UpdateGradingProtocolSchema = z
  .object({
    /** Notes to set per item or section key; null or an empty text removes one. */
    notes: z.record(z.string(), NOTE.nullable()).optional(),
    goodPoints: LONG_TEXT.nullable().optional(),
    badPoints: LONG_TEXT.nullable().optional(),
    generalComment: LONG_TEXT.nullable().optional(),
    writtenScore: z.number().int().min(0).max(100).nullable().optional(),
  })
  .meta({
    id: 'UpdateGradingProtocolInput',
    description: "Change a protocol's notes, good and bad points, comment or written score.",
  });
export type UpdateGradingProtocolInput = z.infer<typeof UpdateGradingProtocolSchema>;

export const GradingProtocolsOpenApiRegistry = {
  ProtocolScore: ProtocolScoreSchema,
  ProtocolMark: ProtocolMarkSchema,
  GradingProtocol: GradingProtocolSchema,
  GradingProtocolsResponse: GradingProtocolsResponseSchema,
  SetProtocolFormInput: SetProtocolFormSchema,
  MarkCheckpointInput: MarkCheckpointSchema,
  UpdateGradingProtocolInput: UpdateGradingProtocolSchema,
};
