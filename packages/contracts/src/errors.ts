/**
 * Uniform error envelope returned by the backend for every non-2xx response.
 *
 *   { error: { code, message, details? } }
 */
import { z } from './zod-openapi.js';

export const ErrorPayloadSchema = z
  .object({
    code: z.string().describe('Stable, machine-readable error code (e.g. `VALIDATION_FAILED`).'),
    message: z
      .string()
      .describe(
        "English description for logs and API users. Clients show a text of their own for `code`, in the user's language, not this.",
      ),
    params: z
      .record(z.string(), z.union([z.string(), z.number()]))
      .optional()
      .describe('Values a client needs to word the error, e.g. `{ level: 3 }` for `LEVEL_TAKEN`.'),
    details: z
      .unknown()
      .optional()
      .describe('Optional structured context — e.g. per-field validation errors.'),
  })
  .meta({
    id: 'ErrorPayload',
    description: 'The body of a uniform error envelope.',
    example: {
      code: 'NOT_FOUND',
      message: 'The requested resource could not be found.',
    },
  });

export const ErrorEnvelopeSchema = z
  .object({
    error: ErrorPayloadSchema,
  })
  .meta({
    id: 'ErrorEnvelope',
    description: 'The uniform error envelope returned for every non-2xx response from the API.',
    example: {
      error: {
        code: 'NOT_FOUND',
        message: 'The requested resource could not be found.',
      },
    },
  });

export type ErrorPayload = z.infer<typeof ErrorPayloadSchema>;
export type ErrorEnvelope = z.infer<typeof ErrorEnvelopeSchema>;

/**
 * Every error code the API returns. `code` is the stable identity of an
 * error: clients translate it (with `params`) instead of showing `message`,
 * so a new code needs a translation in the web app's locale files, and a
 * backend test fails on a code that isn't listed here.
 *
 * The first group is generic, derived from the HTTP status when a thrower
 * gives no code. The rest name one specific situation each.
 */
export const ErrorCodes = {
  // Generic, by HTTP status
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  UNPROCESSABLE: 'UNPROCESSABLE',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  /** An uploaded file whose type is not allowed for its purpose, or whose content does not match its type. */
  FILE_INVALID: 'FILE_INVALID',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL: 'INTERNAL',

  // Accounts and access
  DEACTIVATED: 'DEACTIVATED',
  EMAIL_NOT_VERIFIED: 'EMAIL_NOT_VERIFIED',
  INVALID_TOKEN: 'INVALID_TOKEN',
  INVALID_PASSWORD: 'INVALID_PASSWORD',
  EMAIL_IN_USE: 'EMAIL_IN_USE',
  EMAIL_DEACTIVATED: 'EMAIL_DEACTIVATED',
  ACCOUNT_IN_USE: 'ACCOUNT_IN_USE',
  TOO_YOUNG: 'TOO_YOUNG',
  FEDERATION_REQUIRED: 'FEDERATION_REQUIRED',
  LAST_SYSADMIN: 'LAST_SYSADMIN',
  SELF_DEMOTE: 'SELF_DEMOTE',
  SELF_DEACTIVATE: 'SELF_DEACTIVATE',
  SELF_DELETE: 'SELF_DELETE',
  ALREADY_ACTIVE: 'ALREADY_ACTIVE',
  ALREADY_DEACTIVATED: 'ALREADY_DEACTIVATED',
  MCP_NOT_ALLOWED: 'MCP_NOT_ALLOWED',
  FEATURE_DISABLED: 'FEATURE_DISABLED',

  // Organisations and memberships
  INVALID_PARENT: 'INVALID_PARENT',
  INVALID_COUNTRY: 'INVALID_COUNTRY',
  INVALID_ORGANISATION: 'INVALID_ORGANISATION',
  CYCLE: 'CYCLE',
  HAS_CHILDREN: 'HAS_CHILDREN',
  ORGANISATION_IN_USE: 'ORGANISATION_IN_USE',
  /** An SB&K number for something other than a Swedish club. */
  SBK_ID_NOT_APPLICABLE: 'SBK_ID_NOT_APPLICABLE',
  /** An SB&K number another club already has (`params.club`: its name). */
  SBK_ID_TAKEN: 'SBK_ID_TAKEN',
  AGE_BASIS_FEDERATION_ONLY: 'AGE_BASIS_FEDERATION_ONLY',
  GRADING_THRESHOLDS_FEDERATION_ONLY: 'GRADING_THRESHOLDS_FEDERATION_ONLY',
  TWO_STEPS_NOT_ALLOWED: 'TWO_STEPS_NOT_ALLOWED',
  PROTOCOL_LOCKED: 'PROTOCOL_LOCKED',
  UNKNOWN_CHECKPOINT: 'UNKNOWN_CHECKPOINT',
  PROTOCOL_FORM_LOCKED: 'PROTOCOL_FORM_LOCKED',
  NOT_HEAD_EXAMINER: 'NOT_HEAD_EXAMINER',
  PROTOCOL_ALREADY_APPROVED: 'PROTOCOL_ALREADY_APPROVED',
  MEMBERSHIP_EXISTS: 'MEMBERSHIP_EXISTS',
  INSTRUCTOR_REQUIRES_CLUB: 'INSTRUCTOR_REQUIRES_CLUB',
  STUDENT_REQUIRES_CLUB: 'STUDENT_REQUIRES_CLUB',
  SELF_DEMOTE_BLOCKED: 'SELF_DEMOTE_BLOCKED',
  LAST_ORGADMIN: 'LAST_ORGADMIN',
  AMBIGUOUS_ORGANISATION: 'AMBIGUOUS_ORGANISATION',

  // Club join requests
  ALREADY_MEMBER: 'ALREADY_MEMBER',
  NOT_A_CLUB: 'NOT_A_CLUB',
  REQUEST_PENDING: 'REQUEST_PENDING',
  NOT_PENDING: 'NOT_PENDING',

  // Belt catalogue, techniques and patterns
  LEVEL_TAKEN: 'LEVEL_TAKEN',
  SLUG_REQUIRED: 'SLUG_REQUIRED',
  RANK_SELF_REFERENCE: 'RANK_SELF_REFERENCE',
  RANK_IN_USE: 'RANK_IN_USE',
  SHOGO_IN_USE: 'SHOGO_IN_USE',
  SYSTEM_IN_USE: 'SYSTEM_IN_USE',
  INVALID_CATEGORY: 'INVALID_CATEGORY',
  MISSING_REQUIRED_CATEGORY: 'MISSING_REQUIRED_CATEGORY',
  INVALID_CONTENT: 'INVALID_CONTENT',

  // Grading requirements and history
  AGE_GROUPS_NOT_ALLOWED: 'AGE_GROUPS_NOT_ALLOWED',
  AGE_GROUPS_OVERLAP: 'AGE_GROUPS_OVERLAP',
  BASE_REQUIREMENT_REQUIRED: 'BASE_REQUIREMENT_REQUIRED',
  SOURCE_EVENT: 'SOURCE_EVENT',
  ALREADY_VERIFIED: 'ALREADY_VERIFIED',
  ALREADY_UNVERIFIED: 'ALREADY_UNVERIFIED',
  OPERATION_NOT_PENDING: 'OPERATION_NOT_PENDING',

  // Grading events
  ENROLMENT_CLOSED: 'ENROLMENT_CLOSED',
  ALREADY_ENROLLED: 'ALREADY_ENROLLED',
  RANK_ALREADY_HELD: 'RANK_ALREADY_HELD',
  NOT_IN_GRADING_SCOPE: 'NOT_IN_GRADING_SCOPE',
  RANK_NOT_OFFERED: 'RANK_NOT_OFFERED',
  RANK_NOT_IN_LADDER: 'RANK_NOT_IN_LADDER',
  GRADING_EVENT_HAS_ENROLMENTS: 'GRADING_EVENT_HAS_ENROLMENTS',
  GRADING_EVENT_STARTED: 'GRADING_EVENT_STARTED',
  GRADING_EVENT_HAS_RESULTS: 'GRADING_EVENT_HAS_RESULTS',
  GRADING_EVENT_CANCELLED: 'GRADING_EVENT_CANCELLED',
  ENROLMENT_HAS_RESULT: 'ENROLMENT_HAS_RESULT',
  NOT_EVENT_EXAMINER: 'NOT_EVENT_EXAMINER',
  EXAMINER_NOT_APPOINTED: 'EXAMINER_NOT_APPOINTED',
  EXAMINER_CAP_TOO_LOW: 'EXAMINER_CAP_TOO_LOW',
  CANNOT_GRADE_SELF: 'CANNOT_GRADE_SELF',
  RESULT_BEFORE_GRADING_DATE: 'RESULT_BEFORE_GRADING_DATE',
  RESULT_ALREADY_REPORTED: 'RESULT_ALREADY_REPORTED',
  NOT_A_FEDERATION: 'NOT_A_FEDERATION',
  CONDITION_DEADLINE_BEFORE_GRADING: 'CONDITION_DEADLINE_BEFORE_GRADING',
  CONDITION_RESOLVED: 'CONDITION_RESOLVED',
  /** The grading's shared guest-enrolment link is off, unknown, or the grading no longer takes enrolments. */
  GUEST_LINK_INVALID: 'GUEST_LINK_INVALID',
  /** A guest's confirmation or manage link is unknown or has expired. */
  GUEST_TOKEN_INVALID: 'GUEST_TOKEN_INVALID',
  /** The guest application was already approved, declined or withdrawn. */
  GUEST_APPLICATION_DECIDED: 'GUEST_APPLICATION_DECIDED',
  /** Attaching a guest grading needs a verified email address. */
  GUEST_EMAIL_NOT_VERIFIED: 'GUEST_EMAIL_NOT_VERIFIED',

  // Labels and feedback
  PARENT_CATEGORY_NOT_FOUND: 'PARENT_CATEGORY_NOT_FOUND',
  CATEGORY_TOO_DEEP: 'CATEGORY_TOO_DEEP',
  LABEL_READ_ONLY: 'LABEL_READ_ONLY',
  NOT_LABEL_AUTHOR: 'NOT_LABEL_AUTHOR',
  NOT_AUTHOR: 'NOT_AUTHOR',
  COMMENT_LOCKED: 'COMMENT_LOCKED',

  // Legal texts
  LEGAL_ACKNOWLEDGEMENT_REQUIRED: 'LEGAL_ACKNOWLEDGEMENT_REQUIRED',
  COOKIES_PLATFORM_ONLY: 'COOKIES_PLATFORM_ONLY',
  ORGANISATION_MEMBERS_ONLY: 'ORGANISATION_MEMBERS_ONLY',
  DOCUMENT_EXISTS: 'DOCUMENT_EXISTS',
  DRAFT_EXISTS: 'DRAFT_EXISTS',
  VERSION_NOT_DRAFT: 'VERSION_NOT_DRAFT',
  VERSION_RETIRED: 'VERSION_RETIRED',
  AUTHORITATIVE_TRANSLATION_LOCKED: 'AUTHORITATIVE_TRANSLATION_LOCKED',
  AUTHORITATIVE_TRANSLATION_MISSING: 'AUTHORITATIVE_TRANSLATION_MISSING',
} as const;
export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];

/** Every code, for checks that each has a translation. */
export const ERROR_CODE_LIST = Object.values(ErrorCodes) as readonly ErrorCode[];

export const ErrorEnvelopeOpenApiRegistry = {
  ErrorEnvelope: ErrorEnvelopeSchema,
  ErrorPayload: ErrorPayloadSchema,
} as const;

export { VALIDATION_MESSAGES, type ValidationMessageKey } from './validation-messages.js';
