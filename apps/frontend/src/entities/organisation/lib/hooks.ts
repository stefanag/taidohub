import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
} from '@tanstack/react-query';

import {
  createOrganisation,
  deleteOrganisation,
  getOrganisation,
  listClubsBelow,
  listOrganisations,
  setOrganisationSbkId,
  updateOrganisation,
} from '../api/organisation.api.js';

import type {
  CreateOrganisationInput,
  ListOrganisationsQuery,
  Organisation,
  UpdateOrganisationInput,
} from '@repo/contracts/organisations';


/**
 * TanStack Query options + mutation hooks for the Organisation entity.
 *
 * Keys are tuples namespaced by entity (`['organisations', ...]`) so they can be
 * invalidated en masse from mutations.
 */
export const organisationKeys = {
  all: ['organisations'] as const,
  lists: () => [...organisationKeys.all, 'list'] as const,
  list: (query: ListOrganisationsQuery) => [...organisationKeys.lists(), query] as const,
  details: () => [...organisationKeys.all, 'detail'] as const,
  detail: (id: string) => [...organisationKeys.details(), id] as const,
  clubsBelow: (id: string) => [...organisationKeys.all, 'clubs-below', id] as const,
};

export function listOrganisationsQueryOptions(query: ListOrganisationsQuery = {}) {
  return queryOptions({
    queryKey: organisationKeys.list(query),
    queryFn: () => listOrganisations(query),
  });
}

export function organisationQueryOptions(id: string) {
  return queryOptions({
    queryKey: organisationKeys.detail(id),
    queryFn: () => getOrganisation(id),
    enabled: Boolean(id),
  });
}

/**
 * Fetches a single organisation by id. Thin wrapper around
 * `organisationQueryOptions` — introduced so pages that only need "get one
 * org" (e.g. `OrganisationStatisticsPage`'s header + ancestor breadcrumb)
 * don't have to import `useQuery` alongside the entity, and so tests can
 * mock a single named hook instead of reaching into query options.
 */
export function useOrganisationQuery(id: string) {
  return useQuery(organisationQueryOptions(id));
}

/**
 * Direct children of an organisation (one level down), used for the
 * drill-down list on `OrganisationStatisticsPage`. There is no dedicated
 * "children" endpoint — this just filters `listOrganisations` by `parentId`,
 * which the backend already supports for the admin org list.
 */
export function useOrganisationChildrenQuery(parentId: string) {
  return useQuery(listOrganisationsQueryOptions({ parentId }));
}

// The composed-onSuccess pattern below intentionally spreads `options` FIRST
// and defines `onSuccess` AFTER. Reverse order silently lets a caller-supplied
// `onSuccess` overwrite the invalidating one — the dialog closes but the
// list never refetches.
export function useCreateOrganisation(
  options?: Omit<UseMutationOptions<Organisation, Error, CreateOrganisationInput>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createOrganisation,
    ...options,
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: organisationKeys.lists() });
      options?.onSuccess?.(...args);
    },
  });
}

export interface UpdateOrganisationVariables {
  id: string;
  input: UpdateOrganisationInput;
}

export function useUpdateOrganisation(
  options?: Omit<UseMutationOptions<Organisation, Error, UpdateOrganisationVariables>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: UpdateOrganisationVariables) => updateOrganisation(id, input),
    ...options,
    onSuccess: (data, vars, ...rest) => {
      void queryClient.invalidateQueries({ queryKey: organisationKeys.detail(vars.id) });
      void queryClient.invalidateQueries({ queryKey: organisationKeys.lists() });
      options?.onSuccess?.(data, vars, ...rest);
    },
  });
}

export function useDeleteOrganisation(
  options?: Omit<UseMutationOptions<void, Error, string>, 'mutationFn'>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteOrganisation(id),
    ...options,
    onSuccess: (...args) => {
      void queryClient.invalidateQueries({ queryKey: organisationKeys.all });
      options?.onSuccess?.(...args);
    },
  });
}

/** The clubs anywhere below an organisation, for its admins. */
export function useClubsBelowQuery(id: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: organisationKeys.clubsBelow(id),
    queryFn: () => listClubsBelow(id),
    enabled: options.enabled ?? true,
  });
}

export interface SetSbkIdVariables {
  id: string;
  sbkId: string | null;
}

/**
 * Sets or removes a Swedish club's SB&K number, then refreshes every
 * organisation query (the club, the lists, and the clubs-below lists).
 */
export function useSetSbkIdMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, sbkId }: SetSbkIdVariables) => setOrganisationSbkId(id, sbkId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: organisationKeys.all });
    },
  });
}
