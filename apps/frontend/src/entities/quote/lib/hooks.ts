import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  createQuote,
  deleteQuote,
  getQuoteClubs,
  getQuotes,
  exportQuotes,
  getQuoteSettings,
  importQuotes,
  getRandomQuote,
  removeQuoteBackground,
  saveQuoteSettings,
  setQuoteBackground,
  updateQuote,
} from '../api/quote.api.js';

import type { QuoteFile, QuoteScopeQuery, SaveQuoteInput } from '@repo/contracts/quotes';

export const quoteKeys = {
  all: ['quotes'] as const,
  list: (scope: QuoteScopeQuery) =>
    [...quoteKeys.all, 'list', scope.scope ?? scope.organisationId ?? ''] as const,
  random: () => [...quoteKeys.all, 'random'] as const,
  clubs: () => [...quoteKeys.all, 'clubs'] as const,
  settings: (organisationId: string) => [...quoteKeys.all, 'settings', organisationId] as const,
};

export function quotesQueryOptions(scope: QuoteScopeQuery) {
  return queryOptions({ queryKey: quoteKeys.list(scope), queryFn: () => getQuotes(scope) });
}

export function quoteClubsQueryOptions() {
  return queryOptions({ queryKey: quoteKeys.clubs(), queryFn: getQuoteClubs });
}

export function quoteSettingsQueryOptions(organisationId: string) {
  return queryOptions({
    queryKey: quoteKeys.settings(organisationId),
    queryFn: () => getQuoteSettings(organisationId),
  });
}

/**
 * A random quote for the dashboard, in all three languages: a change of
 * interface language shows the same quote in the new language. Kept for the
 * session (no refetch on focus), so the card does not change under the
 * reader; "new quote" refetches.
 */
export function randomQuoteQueryOptions() {
  return queryOptions({
    queryKey: quoteKeys.random(),
    queryFn: getRandomQuote,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
}

function useInvalidateQuotes() {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: quoteKeys.all });
}

/**
 * Saves a quote (creates it when `id` is null), then its background picture
 * when it changed: `file` sets it, `null` removes it, `undefined` keeps it.
 */
export function useSaveQuote() {
  const invalidate = useInvalidateQuotes();
  return useMutation({
    mutationFn: async ({
      id,
      scope,
      input,
      file,
    }: {
      id: string | null;
      scope: QuoteScopeQuery;
      input: SaveQuoteInput;
      file?: File | null | undefined;
    }) => {
      let quote = id ? await updateQuote(id, input) : await createQuote(scope, input);
      if (file) quote = await setQuoteBackground(quote.id, file);
      else if (file === null && quote.imageUrl) quote = await removeQuoteBackground(quote.id);
      return quote;
    },
    onSettled: invalidate,
  });
}

export function useDeleteQuote() {
  const invalidate = useInvalidateQuotes();
  return useMutation({ mutationFn: (id: string) => deleteQuote(id), onSettled: invalidate });
}

/**
 * Turns the system standard quotes on or off for a club's members. The saved
 * settings go straight into the cache, so a switch bound to them does not
 * show the old value while they are fetched again.
 */
export function useSaveQuoteSettings() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateQuotes();
  return useMutation({
    mutationFn: ({
      organisationId,
      includeSystemQuotes,
    }: {
      organisationId: string;
      includeSystemQuotes: boolean;
    }) => saveQuoteSettings(organisationId, includeSystemQuotes),
    onSuccess: (settings) =>
      queryClient.setQueryData(quoteKeys.settings(settings.organisationId), settings),
    onSettled: invalidate,
  });
}

/** Fetches the scope's quotes as a file (for download). */
export function useExportQuotes() {
  return useMutation({ mutationFn: (scope: QuoteScopeQuery) => exportQuotes(scope) });
}

/** Adds a quote file's quotes to the scope, skipping those already there. */
export function useImportQuotes() {
  const invalidate = useInvalidateQuotes();
  return useMutation({
    mutationFn: ({ scope, file }: { scope: QuoteScopeQuery; file: QuoteFile }) =>
      importQuotes(scope, file),
    onSettled: invalidate,
  });
}
