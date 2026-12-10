/**
 * Central OpenAPI integration helper.
 *
 * Zod 4 has `.meta({...})` built-in, so no prototype extension is required.
 * Schema → OpenAPI conversion is delegated to `zod-openapi`'s `createSchema`.
 */
import { type ZodTypeAny } from 'zod';
import { createSchema } from 'zod-openapi';

import { AuditLogOpenApiRegistry } from './audit-log.js';
import { AuthOpenApiRegistry } from './auth.js';
import { BeltSystemsOpenApiRegistry } from './belt-systems.js';
import { ClassificationCategoryOpenApiRegistry } from './classification-category.js';
import { ErrorEnvelopeOpenApiRegistry } from './errors.js';
import { FeatureFlagsOpenApiRegistry } from './feature-flags.js';
import { GradingRequirementsOpenApiRegistry } from './grading-requirements.js';
import { LabelsOpenApiRegistry } from './labels.js';
import { LegalDocumentsOpenApiRegistry } from './legal-documents.js';
import { RegistrationOpenApiRegistry } from './registration.js';
import { TrainingLogOpenApiRegistry } from './training-log.js';
import { GradingEventsOpenApiRegistry } from './grading-events.js';
import { GradingProtocolsOpenApiRegistry } from './grading-protocols.js';
import { ClubJoinRequestsOpenApiRegistry } from './club-join-requests.js';
import { AccountExportOpenApiRegistry } from './account-export.js';
import { OrganisationsOpenApiRegistry } from './organisations.js';
import { PatternOpenApiRegistry } from './patterns.js';
import { PendingOperationsOpenApiRegistry } from './pending-operations.js';
import { ProfileOpenApiRegistry } from './profile.js';
import { ProgressOpenApiRegistry } from './progress.js';
import { RankHistoryOpenApiRegistry } from './rank-history.js';
import { BeltRanksOpenApiRegistry } from './ranks.js';
import { ShogoTitlesOpenApiRegistry } from './shogo-titles.js';
import { StatisticsOpenApiRegistry } from './statistics.js';
import { StudentsOpenApiRegistry } from './students.js';
import { TechniqueOpenApiRegistry } from './techniques.js';
import { UsersOpenApiRegistry } from './users.js';

import type { OpenAPIObject, SchemaObject, ReferenceObject } from 'openapi3-ts/oas31';

/**
 * A registry maps OpenAPI component names to the Zod schemas that describe them.
 * Each resource module exports one of these and `registerContractSchemas` merges
 * them into the Swagger document.
 */
export type ZodSchemaRegistry = Record<string, ZodTypeAny>;

/**
 * Convert each schema in the supplied (or default) registries to an OpenAPI
 * schema object and merge them into `document.components.schemas` under their
 * registry keys.
 *
 * The backend calls this against the document produced by
 * `SwaggerModule.createDocument(...)` so every shared schema lands under a
 * stable `$ref`-able name.
 */
export function registerContractSchemas(
  document: OpenAPIObject,
  registries: ZodSchemaRegistry[] = [
    ErrorEnvelopeOpenApiRegistry,
    AuthOpenApiRegistry,
    UsersOpenApiRegistry,
    OrganisationsOpenApiRegistry,
    AuditLogOpenApiRegistry,
    ProfileOpenApiRegistry,
    BeltSystemsOpenApiRegistry,
    BeltRanksOpenApiRegistry,
    ShogoTitlesOpenApiRegistry,
    RankHistoryOpenApiRegistry,
    LabelsOpenApiRegistry,
    FeatureFlagsOpenApiRegistry,
    ClassificationCategoryOpenApiRegistry,
    TechniqueOpenApiRegistry,
    PatternOpenApiRegistry,
    ProgressOpenApiRegistry,
    StudentsOpenApiRegistry,
    GradingRequirementsOpenApiRegistry,
    StatisticsOpenApiRegistry,
    PendingOperationsOpenApiRegistry,
    LegalDocumentsOpenApiRegistry,
    RegistrationOpenApiRegistry,
    TrainingLogOpenApiRegistry,
    GradingEventsOpenApiRegistry,
    GradingProtocolsOpenApiRegistry,
    ClubJoinRequestsOpenApiRegistry,
    AccountExportOpenApiRegistry,
  ],
): OpenAPIObject {
  document.components ??= {};
  document.components.schemas ??= {};

  const target = document.components.schemas as Record<string, SchemaObject | ReferenceObject>;

  for (const registry of registries) {
    for (const [name, schema] of Object.entries(registry)) {
      // `io: 'input'` lets schemas with `.default()` / other transforms
      // render — they describe how request bodies *enter* the API. For
      // pure response shapes this is a no-op (input === output).
      const { schema: openApiSchema } = createSchema(schema, { io: 'input' });
      target[name] = openApiSchema as unknown as SchemaObject;
    }
  }

  return document;
}

/**
 * The canonical map of every contract registry. Useful when callers want to
 * iterate registries themselves rather than relying on the default merge.
 */
export const ContractRegistries = {
  errors: ErrorEnvelopeOpenApiRegistry,
  auth: AuthOpenApiRegistry,
  users: UsersOpenApiRegistry,
  organisations: OrganisationsOpenApiRegistry,
  auditLog: AuditLogOpenApiRegistry,
  profile: ProfileOpenApiRegistry,
  beltSystems: BeltSystemsOpenApiRegistry,
  beltRanks: BeltRanksOpenApiRegistry,
  shogoTitles: ShogoTitlesOpenApiRegistry,
  rankHistory: RankHistoryOpenApiRegistry,
  labels: LabelsOpenApiRegistry,
  featureFlags: FeatureFlagsOpenApiRegistry,
  classificationCategory: ClassificationCategoryOpenApiRegistry,
  techniques: TechniqueOpenApiRegistry,
  patterns: PatternOpenApiRegistry,
  progress: ProgressOpenApiRegistry,
  students: StudentsOpenApiRegistry,
  gradingRequirements: GradingRequirementsOpenApiRegistry,
  statistics: StatisticsOpenApiRegistry,
  legalDocuments: LegalDocumentsOpenApiRegistry,
  registration: RegistrationOpenApiRegistry,
  trainingLog: TrainingLogOpenApiRegistry,
  gradingEvents: GradingEventsOpenApiRegistry,
  gradingProtocols: GradingProtocolsOpenApiRegistry,
  clubJoinRequests: ClubJoinRequestsOpenApiRegistry,
  accountExport: AccountExportOpenApiRegistry,
} as const;
