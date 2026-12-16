import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';

import {
  createQuote,
  deleteQuote,
  getQuoteClubs,
  getQuotes,
  getRandomQuote,
  removeQuoteBackground,
  setQuoteBackground,
  updateQuote,
} from '../api/quote.api.js';

import type { QuoteLang, QuoteScopeQuery, SaveQuoteInput } from '@repo/contracts/quotes';

export const quoteKeys = {
  all: ['quotes'] as const,
  list: (scope: QuoteScopeQuery) =>
    [...quoteKeys.all, 'list', scope.scope ?? scope.organisationId ?? ''] as const,
  random: (lang: QuoteLang) => [...quoteKeys.all, 'random', lang] as const,
  clubs: () => [...quoteKeys.all, 'clubs'] as const,
};

export function quotesQueryOptions(scope: QuoteScopeQuery) {
  return queryOptions({ queryKey: quoteKeys.list(scope), queryFn: () => getQuotes(scope) });
}

export function quoteClubsQueryOptions() {
  return queryOptions({ queryKey: quoteKeys.clubs(), queryFn: getQuoteClubs });
}

/**
 * A random quote for the dashboard. Kept for the session (no refetch on
 * focus), so the card does not change under the reader; "new quote" refetches.
 */
export function randomQuoteQueryOptions(lang: QuoteLang) {
  return queryOptions({
    queryKey: quoteKeys.random(lang),
    queryFn: () => getRandomQuote(lang),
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
