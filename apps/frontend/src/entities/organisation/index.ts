export type {
  CreateOrganisationInput,
  FederationClubsResponse,
  ListOrganisationsQuery,
  ListOrganisationsResponse,
  Organisation,
  OrganisationType,
  UpdateOrganisationInput,
} from '@repo/contracts/organisations';

export {
  CreateOrganisationSchema,
  UpdateOrganisationSchema,
  OrganisationSchema,
  OrganisationTypeSchema,
  ISO_3166_ALPHA3_CODES,
} from '@repo/contracts/organisations';

export {
  createOrganisation,
  deleteOrganisation,
  getOrganisation,
  listClubsBelow,
  listOrganisations,
  setOrganisationSbkId,
  updateOrganisation,
} from './api/organisation.api.js';

export {
  listOrganisationsQueryOptions,
  organisationKeys,
  organisationQueryOptions,
  useCreateOrganisation,
  useDeleteOrganisation,
  useOrganisationChildrenQuery,
  useOrganisationQuery,
  useClubsBelowQuery,
  useSetSbkIdMutation,
  useUpdateOrganisation,
  type SetSbkIdVariables,
  type UpdateOrganisationVariables,
} from './lib/hooks.js';

export { buildTree, type OrganisationNode } from './lib/buildTree.js';
export { countryAlpha2, countryName } from './lib/countryName.js';
export { displayName } from './lib/displayName.js';
