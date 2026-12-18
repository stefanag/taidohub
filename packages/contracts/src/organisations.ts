import { GradingAgeBasisSchema } from './grading-age.js';
import { GradingThresholdsSchema } from './grading-checklists.js';
import { isIsoAlpha3 } from './iso-3166-alpha3.js';
import { LabelFilterSchema } from './labels.js';
import { VALIDATION_MESSAGES } from './validation-messages.js';
import { z } from './zod-openapi.js';

const UUID_EXAMPLE = '7d3a2e0e-2e8c-4b7a-9a6e-1f9d1e54b8f5';
const ISO_DATETIME_EXAMPLE = '2025-04-02T08:00:00.000Z';

export const OrganisationTypeSchema = z
  .enum(['international_federation', 'national_federation', 'club'])
  .meta({ id: 'OrganisationType', description: 'Organisation type (immutable after create).' });

export type OrganisationType = z.infer<typeof OrganisationTypeSchema>;

const CountrySchema = z
  .string()
  .regex(/^[A-Z]{3}$/, VALIDATION_MESSAGES.countryFormat)
  .refine(isIsoAlpha3, { message: VALIDATION_MESSAGES.countryUnknown });

const OptionalEmail = z.string().email().nullable().optional();

// Bare object shape (no refine, no meta). Kept as a plain `ZodObject` so we
// can derive Create/Update via `.omit()` / `.partial()` — once you wrap a
// schema in `.superRefine()` it becomes `ZodEffects` and those methods are
// no longer available.
const OrganisationObject = z.object({
  id: z.string().uuid().describe('Unique identifier.'),
  parentId: z.string().uuid().nullable().describe('Parent organisation id, null for international federations.'),
  type: OrganisationTypeSchema,
  shortCode: z.string().min(1).max(20).describe('Short display code, e.g. "WTF".'),
  slug: z.string().min(1).max(100).nullable().describe('URL-safe full name. Unique when present.'),
  country: CountrySchema.nullable().describe(
    'ISO 3166-1 alpha-3 country code. Null for international federations.',
  ),
  nameEn: z.string().min(1).max(200),
  nameSv: z.string().min(1).max(200),
  nameFi: z.string().min(1).max(200),
  nameJa: z.string().max(200).nullable(),
  logoUrl: z.string().url().nullable(),
  address: z.string().nullable(),
  contactEmail: OptionalEmail,
  headInstructorId: z.string().nullable(),
  gradingAgeBasis: GradingAgeBasisSchema.nullable().describe(
    'National federations only: how age is counted for grading requirements in its clubs. Null = exact age on the grading date.',
  ),
  gradingThresholds: GradingThresholdsSchema.nullable().describe(
    "Federations only: the score thresholds behind the suggested grading result in gradings under it. Null = the nearest federation above that has them, else Svenska Taidoförbundet's (81 pass, 91 two steps).",
  ),
  sbkId: z
    .string()
    .nullable()
    .describe(
      "Swedish clubs only: the club's number at Svenska Budo & Kampsportsförbundet (SB&K), 1–6 digits. Unique; null when not set. Set through PUT /organisations/{id}/sbk-id.",
    ),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

// Country presence is dictated by `type`: international federations must
// have `country: null` (they're supra-national), and national federations
// / clubs must have a valid ISO code. Reported as an issue on `country` so
// the form surfaces it under the country field.
function enforceCountryByType(
  data: { type: OrganisationType; country: string | null },
  ctx: z.RefinementCtx,
): void {
  if (data.type === 'international_federation' && data.country !== null) {
    ctx.addIssue({
      code: 'custom',
      path: ['country'],
      message: VALIDATION_MESSAGES.countryNotAllowed,
    });
  }
  if (data.type !== 'international_federation' && data.country === null) {
    ctx.addIssue({
      code: 'custom',
      path: ['country'],
      message: VALIDATION_MESSAGES.countryRequired,
    });
  }
}

export const OrganisationSchema = OrganisationObject.superRefine(enforceCountryByType).meta({
  id: 'Organisation',
  example: {
    id: UUID_EXAMPLE,
    parentId: null,
    type: 'international_federation',
    shortCode: 'WTF',
    slug: 'world-taido-federation',
    country: null,
    nameEn: 'World Taido Federation',
    nameSv: 'Världstaidoförbundet',
    nameFi: 'Maailman Taidoliitto',
    nameJa: '世界躰道連盟',
    logoUrl: null,
    address: null,
    contactEmail: null,
    headInstructorId: null,
    gradingAgeBasis: null,
    gradingThresholds: null,
    sbkId: null,
    createdAt: ISO_DATETIME_EXAMPLE,
    updatedAt: ISO_DATETIME_EXAMPLE,
  },
});

export const CreateOrganisationSchema = OrganisationObject.omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  sbkId: true,
})
  .extend({
    gradingAgeBasis: GradingAgeBasisSchema.nullable().optional(),
    gradingThresholds: GradingThresholdsSchema.nullable().optional(),
  })
  .superRefine(enforceCountryByType)
  .meta({ id: 'CreateOrganisationInput' });

// Not `.strict()` deliberately: clients (and the `OrganisationForm` in
// particular) routinely round-trip the full `Organisation` row, including
// `id` / `createdAt` / `updatedAt` / `type`. Stripping silently keeps the
// API permissive on the wire; the repo's writable-key allow-list is what
// actually enforces immutability of `type` (and prevents mass-assignment
// of `id`, timestamps, etc.).
//
// No cross-field refine here: a partial update can't see `type` (it's
// immutable and stripped above), so we can't validate the country rule
// from the patch alone. The service layer enforces it against the
// existing row's type before writing.
export const UpdateOrganisationSchema = OrganisationObject.omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  type: true,
  // Set only through PUT /organisations/{id}/sbk-id, which federation
  // admins above the club may also use.
  sbkId: true,
})
  .partial()
  .meta({ id: 'UpdateOrganisationInput' });

export const ListOrganisationsQuerySchema = z
  .object({
    type: OrganisationTypeSchema.optional(),
    country: CountrySchema.optional(),
    parentId: z.string().uuid().nullable().optional(),
    q: z.string().optional(),
    ...LabelFilterSchema.shape,
  })
  .meta({ id: 'ListOrganisationsQuery' });

export const ListOrganisationsResponseSchema = z
  .object({
    data: OrganisationSchema.array(),
    total: z.number().int().nonnegative(),
  })
  .meta({ id: 'ListOrganisationsResponse' });

/** A club's SB&K number: 1–6 digits. */
export const SbkIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{1,6}$/, VALIDATION_MESSAGES.sbkIdFormat)
  .meta({
    id: 'SbkId',
    description: "A Swedish club's number at Svenska Budo & Kampsportsförbundet, 1–6 digits.",
    example: '1400',
  });

export const SetSbkIdSchema = z
  .object({
    sbkId: SbkIdSchema.nullable().describe('The number, or null to remove it.'),
  })
  .meta({
    id: 'SetSbkIdInput',
    description: "Sets or removes a Swedish club's SB&K number.",
    example: { sbkId: '1400' },
  });

export const FederationClubsResponseSchema = z
  .object({
    data: OrganisationSchema.array(),
  })
  .meta({
    id: 'FederationClubsResponse',
    description: 'The clubs anywhere under a federation, by name.',
  });

export type Organisation = z.infer<typeof OrganisationSchema>;
export type SetSbkIdInput = z.infer<typeof SetSbkIdSchema>;
export type FederationClubsResponse = z.infer<typeof FederationClubsResponseSchema>;
export type CreateOrganisationInput = z.infer<typeof CreateOrganisationSchema>;
export type UpdateOrganisationInput = z.infer<typeof UpdateOrganisationSchema>;
export type ListOrganisationsQuery = z.infer<typeof ListOrganisationsQuerySchema>;
export type ListOrganisationsResponse = z.infer<typeof ListOrganisationsResponseSchema>;

export const OrganisationsOpenApiRegistry = {
  Organisation: OrganisationSchema,
  OrganisationType: OrganisationTypeSchema,
  SbkId: SbkIdSchema,
  SetSbkIdInput: SetSbkIdSchema,
  FederationClubsResponse: FederationClubsResponseSchema,
  CreateOrganisationInput: CreateOrganisationSchema,
  UpdateOrganisationInput: UpdateOrganisationSchema,
  ListOrganisationsQuery: ListOrganisationsQuerySchema,
  ListOrganisationsResponse: ListOrganisationsResponseSchema,
} as const;

export { ISO_3166_ALPHA3_CODES, isIsoAlpha3 } from './iso-3166-alpha3.js';
export type { IsoAlpha3 } from './iso-3166-alpha3.js';
