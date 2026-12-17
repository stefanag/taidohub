import {
  FederationClubsResponseSchema,
  ListOrganisationsResponseSchema,
  OrganisationSchema,
  type CreateOrganisationInput,
  type FederationClubsResponse,
  type ListOrganisationsQuery,
  type ListOrganisationsResponse,
  type Organisation,
  type UpdateOrganisationInput,
} from '@repo/contracts/organisations';
import { OrganisationsRoutes } from '@repo/contracts/routes';

import { httpClient } from '@/shared/api';

/**
 * Network surface for the Organisation entity.
 *
 * Every response is parsed with the Zod schemas from `@repo/contracts/organisations`
 * so the frontend cannot drift away from the backend's actual response shape.
 */

export async function listOrganisations(
  query: ListOrganisationsQuery = {},
): Promise<ListOrganisationsResponse> {
  const raw = await httpClient(OrganisationsRoutes.base, {
    query: {
      type: query.type,
      country: query.country,
      parentId: query.parentId ?? undefined,
      q: query.q,
    },
  });
  return ListOrganisationsResponseSchema.parse(raw);
}

export async function getOrganisation(id: string): Promise<Organisation> {
  const raw = await httpClient(OrganisationsRoutes.byId(id));
  return OrganisationSchema.parse(raw);
}

export async function createOrganisation(
  input: CreateOrganisationInput,
): Promise<Organisation> {
  const raw = await httpClient(OrganisationsRoutes.base, {
    method: 'POST',
    body: input,
  });
  return OrganisationSchema.parse(raw);
}

export async function updateOrganisation(
  id: string,
  input: UpdateOrganisationInput,
): Promise<Organisation> {
  const raw = await httpClient(OrganisationsRoutes.byId(id), {
    method: 'PATCH',
    body: input,
  });
  return OrganisationSchema.parse(raw);
}

export async function deleteOrganisation(id: string): Promise<void> {
  await httpClient(OrganisationsRoutes.byId(id), { method: 'DELETE' });
}

/** Sets or removes a Swedish club's SB&K number. */
export async function setOrganisationSbkId(
  id: string,
  sbkId: string | null,
): Promise<Organisation> {
  const raw = await httpClient(OrganisationsRoutes.sbkId(id), {
    method: 'PUT',
    body: { sbkId },
  });
  return OrganisationSchema.parse(raw);
}

/** The clubs anywhere below an organisation (for its admins). */
export async function listClubsBelow(id: string): Promise<FederationClubsResponse> {
  const raw = await httpClient(OrganisationsRoutes.clubsBelow(id));
  return FederationClubsResponseSchema.parse(raw);
}
