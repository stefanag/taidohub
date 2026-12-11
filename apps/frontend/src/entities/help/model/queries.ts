import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { loadArticle, loadArticles, type HelpArticle } from '../api/articles.js';

import { helpLanguage } from './catalog.js';

/** The articles never change while the app runs. */
const forever = { staleTime: Infinity, gcTime: Infinity } as const;

/** Every help article in the UI language. */
export function useHelpArticles(language: string): UseQueryResult<HelpArticle[]> {
  const lang = helpLanguage(language);
  return useQuery({
    queryKey: ['help', 'articles', lang],
    queryFn: () => loadArticles(lang),
    ...forever,
  });
}

/** One help article in the UI language; `null` for an unknown slug. */
export function useHelpArticle(
  slug: string | undefined,
  language: string,
): UseQueryResult<HelpArticle | null> {
  const lang = helpLanguage(language);
  return useQuery({
    queryKey: ['help', 'article', slug, lang],
    queryFn: async () => (slug ? ((await loadArticle(slug, lang)) ?? null) : null),
    enabled: slug !== undefined,
    ...forever,
  });
}
