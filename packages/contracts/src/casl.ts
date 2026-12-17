/**
 * CASL subject + action vocabulary shared by the backend (rule definitions and
 * guards) and the frontend (`<Can>` gating). Keeping the union here ensures
 * both sides agree on the set of permissions.
 */
import { z } from './zod-openapi.js';

/** Zod enum for runtime validation (e.g. parsing config or JSON). */
export const ActionSchema = z.enum(['create', 'read', 'update', 'delete', 'use', 'manage']).meta({
  id: 'Action',
  description:
    'A CASL action (verb) — `manage` is a wildcard covering every other action. `use` gates access to a feature as a whole (e.g. the MCP server).',
  example: 'read',
});

/** Zod enum for runtime validation of subject names. */
export const SubjectSchema = z
  .enum([
    'User',
    'Organisation',
    'AuditLog',
    'OrganisationMembership',
    'BeltSystem',
    'BeltRank',
    'RankHistory',
    'ShogoTitle',
    'Tag',
    'Category',
    'TagAttachment',
    'CategoryAttachment',
    'FeatureFlag',
    'ClassificationCategory',
    'Technique',
    'Pattern',
    'Progress',
    'RequirementSet',
    'Student',
    'FeedbackThread',
    'Statistics',
    'Mcp',
    'PendingOperation',
    'LegalDocument',
    'TrainingSession',
    'ClubJoinRequest',
    'GradingEvent',
    'GradingEnrolment',
    'GradingExaminer',
    'GradingCondition',
    'GradingResult',
    'GradingProtocol',
    'Quote',
    'all',
  ])
  .meta({
    id: 'Subject',
    description:
      'A CASL subject (noun) the user can act upon. `all` is the wildcard covering every subject.',
    example: 'Organisation',
  });

/** TypeScript string-literal unions inferred from the Zod enums. */
export type AppAction = z.infer<typeof ActionSchema>;
/** String-only subject name union (matches the Zod enum). */
export type AppSubjectName = z.infer<typeof SubjectSchema>;

/**
 * Typed subject shapes used by CASL for instance-level rule matching.
 *
 * These describe ONLY the "condition surface area" — the fields that any
 * `builder.can(action, 'Foo', { ... })` rule actually filters on. They are
 * intentionally decoupled from the API DTO and the Drizzle row types: both
 * can be tagged with the `__caslSubjectType__` discriminator and still
 * satisfy these shapes, even though they disagree on e.g. `Date` vs `string`
 * for timestamps.
 *
 * All fields are optional because CASL needs to match arbitrary subsets of
 * conditions and a partially-hydrated subject must still typecheck.
 */
export type UserSubjectShape = {
  readonly __caslSubjectType__: 'User';
  id?: string;
};

export type OrganisationSubjectShape = {
  readonly __caslSubjectType__: 'Organisation';
  id?: string;
  /**
   * `[self, parent, …, root]`, attached by the service only where a
   * federation's admins may act on organisations below it (the SB&K
   * number); not a column.
   */
  ancestorIds?: string[];
};

export type AuditLogSubjectShape = {
  readonly __caslSubjectType__: 'AuditLog';
  id?: string;
  entityType?: string;
  entityId?: string;
};

export type OrganisationMembershipSubjectShape = {
  readonly __caslSubjectType__: 'OrganisationMembership';
  id?: string;
  userId?: string;
  organisationId?: string;
  role?: 'orgadmin' | 'instructor' | 'student';
};

export type BeltSystemSubjectShape = {
  readonly __caslSubjectType__: 'BeltSystem';
  id?: string;
  organisationId?: string | null;
};

export type BeltRankSubjectShape = {
  readonly __caslSubjectType__: 'BeltRank';
  id?: string;
  systemId?: string;
  organisationId?: string | null;
};

export type RankHistorySubjectShape = {
  readonly __caslSubjectType__: 'RankHistory';
  id?: string;
  userId?: string;
  source?: 'event' | 'external';
  recordedByUserId?: string;
};

export type ShogoTitleSubjectShape = {
  readonly __caslSubjectType__: 'ShogoTitle';
  code?: string;
};

export type TagSubjectShape = {
  readonly __caslSubjectType__: 'Tag';
  id?: string;
  organisationId?: string | null;
  createdByUserId?: string | null;
};

export type CategorySubjectShape = {
  readonly __caslSubjectType__: 'Category';
  id?: string;
  organisationId?: string | null;
  createdByUserId?: string | null;
  parentId?: string | null;
};

export type TagAttachmentSubjectShape = {
  readonly __caslSubjectType__: 'TagAttachment';
  id?: string;
  tagId?: string;
  targetType?: string;
  targetId?: string;
  attachedByUserId?: string | null;
};

export type CategoryAttachmentSubjectShape = {
  readonly __caslSubjectType__: 'CategoryAttachment';
  id?: string;
  categoryId?: string;
  targetType?: string;
  targetId?: string;
  attachedByUserId?: string | null;
};

export type FeatureFlagSubjectShape = {
  readonly __caslSubjectType__: 'FeatureFlag';
  code?: string;
};

export type ClassificationCategorySubjectShape = {
  readonly __caslSubjectType__: 'ClassificationCategory';
};

export type TechniqueSubjectShape = {
  readonly __caslSubjectType__: 'Technique';
  /** Set on instance rows so orgadmin conditional rules can scope to their org. */
  createdByOrganisationId?: string | null;
};

export type PatternSubjectShape = {
  readonly __caslSubjectType__: 'Pattern';
  /** Set on instance rows so orgadmin conditional rules can scope to their org. */
  createdByOrganisationId?: string | null;
};

export type ProgressSubjectShape = {
  readonly __caslSubjectType__: 'Progress';
  /** Scopes regular users to their own rows. */
  userId?: string;
};

export type StudentSubjectShape = {
  readonly __caslSubjectType__: 'Student';
  /** Org ids the student is a member of (one entry per membership row). */
  organisationIds?: readonly string[];
};

export type RequirementSetSubjectShape = {
  readonly __caslSubjectType__: 'RequirementSet';
  id?: string;
  organisationId?: string | null;
  isActive?: boolean;
};

/**
 * Shape used to gate access to a feedback thread. The fine-grained
 * access logic (subject / sysadmin / club admin / linked instructor /
 * grading examiner) is too cross-table for CASL conditions to express
 * cleanly, so the backend's `FeedbackService.canAccessThread()` does the
 * full check procedurally. CASL here only models the broad "this user
 * may interact with the feedback feature at all" gate.
 */
export type FeedbackThreadSubjectShape = {
  readonly __caslSubjectType__: 'FeedbackThread';
  id?: string;
  studentId?: string;
  entityType?: string;
  entityId?: string;
};

/**
 * Statistics rows have no persistent id in the DB — they're identified by
 * `scopeType` + `scopeId` (e.g. `organisation` + org id). `id` is kept
 * optional for CASL's own conditional-rule engine, not because the row has one.
 */
export type StatisticsSubjectShape = {
  readonly __caslSubjectType__: 'Statistics';
  id?: string;
  scopeType: 'platform' | 'organisation' | 'user';
  scopeId: string;
  organisationId?: string;
};

/** The MCP server as a whole. Only class-level rules (`use Mcp`). */
export type McpSubjectShape = {
  readonly __caslSubjectType__: 'Mcp';
};

/** A write proposed by an AI client, waiting for its proposer to approve it. */
export type PendingOperationSubjectShape = {
  readonly __caslSubjectType__: 'PendingOperation';
  id?: string;
  createdByUserId?: string;
};

/**
 * The full CASL subject union: either a bare subject name (for class-level
 * rules like `can('create', 'Organisation')`) or a tagged subject shape (for
 * instance-level rules and for dispatching on a real row passed to
 * `throwUnlessCan`).
 */
export type LegalDocumentSubjectShape = {
  readonly __caslSubjectType__: 'LegalDocument';
  id?: string;
  /** Null for the platform's own texts. */
  organisationId?: string | null;
};

export type TrainingSessionSubjectShape = {
  readonly __caslSubjectType__: 'TrainingSession';
  /** A training log is private: only its owner may touch it. */
  userId?: string;
};

export type ClubJoinRequestSubjectShape = {
  readonly __caslSubjectType__: 'ClubJoinRequest';
  /** The applicant. */
  userId?: string;
  /** The club asked to join. */
  organisationId?: string;
};

export type GradingEventSubjectShape = {
  readonly __caslSubjectType__: 'GradingEvent';
  /** The organising club or federation. */
  organisationId?: string;
};

export type GradingEnrolmentSubjectShape = {
  readonly __caslSubjectType__: 'GradingEnrolment';
  /** The enrolled taidoka. */
  userId?: string | null;
};

export type GradingExaminerSubjectShape = {
  readonly __caslSubjectType__: 'GradingExaminer';
  /** The appointing national or international federation. */
  organisationId?: string;
};

export type GradingConditionSubjectShape = {
  readonly __caslSubjectType__: 'GradingCondition';
  /** The examiner who follows the condition up. */
  responsibleExaminerId?: string | null;
};

export type GradingResultSubjectShape = {
  readonly __caslSubjectType__: 'GradingResult';
  /** The organisation whose gradings the results are from. */
  organisationId?: string;
};

export type GradingProtocolSubjectShape = {
  readonly __caslSubjectType__: 'GradingProtocol';
  /** The examiner who records the protocol. */
  examinerUserId?: string | null;
};

export type QuoteSubjectShape = {
  readonly __caslSubjectType__: 'Quote';
  /** The club the quote belongs to; null for a system standard quote. */
  organisationId?: string | null;
};

export type AppSubject =
  | AppSubjectName
  | UserSubjectShape
  | OrganisationSubjectShape
  | AuditLogSubjectShape
  | OrganisationMembershipSubjectShape
  | BeltSystemSubjectShape
  | BeltRankSubjectShape
  | RankHistorySubjectShape
  | ShogoTitleSubjectShape
  | TagSubjectShape
  | CategorySubjectShape
  | TagAttachmentSubjectShape
  | CategoryAttachmentSubjectShape
  | FeatureFlagSubjectShape
  | ClassificationCategorySubjectShape
  | TechniqueSubjectShape
  | PatternSubjectShape
  | ProgressSubjectShape
  | RequirementSetSubjectShape
  | StudentSubjectShape
  | FeedbackThreadSubjectShape
  | StatisticsSubjectShape
  | McpSubjectShape
  | PendingOperationSubjectShape
  | LegalDocumentSubjectShape
  | TrainingSessionSubjectShape
  | ClubJoinRequestSubjectShape
  | GradingEventSubjectShape
  | GradingEnrolmentSubjectShape
  | GradingExaminerSubjectShape
  | GradingConditionSubjectShape
  | GradingResultSubjectShape
  | GradingProtocolSubjectShape
  | QuoteSubjectShape;

/**
 * Tuple type compatible with `MongoAbility<[AppAction, AppSubject]>` from
 * `@casl/ability`. Consumers re-export their own ability type using this:
 *
 *   import type { MongoAbility } from '@casl/ability';
 *   import type { AppAbilityTuple } from '@repo/contracts/casl';
 *   export type AppAbility = MongoAbility<AppAbilityTuple>;
 */
export type AppAbilityTuple = [AppAction, AppSubject];

export const Actions = ActionSchema.options;
export const Subjects = SubjectSchema.options;
