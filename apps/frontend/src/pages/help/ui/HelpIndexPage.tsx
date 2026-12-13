import { Link } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { HELP_GROUPS, useHelpArticles, type HelpArticle } from '@/entities/help';
import { useFeatureFlag } from '@/shared/lib/feature-flags';
import { Input, Label } from '@/shared/ui';

const matches = (article: HelpArticle, query: string): boolean =>
  `${article.title}\n${article.body}`.toLocaleLowerCase().includes(query.toLocaleLowerCase());

/**
 * `/help`: every help article, grouped like the sidebar, with a search over
 * titles and text. Public, so it can be read without signing in.
 */
export function HelpIndexPage(): React.ReactElement {
  const { t, i18n } = useTranslation();
  const enabled = useFeatureFlag('help');
  const { data: articles, isPending, isError } = useHelpArticles(i18n.language);
  const [query, setQuery] = React.useState('');
  const searchId = React.useId();

  if (!enabled) {
    return (
      <main className="mx-auto w-full max-w-3xl p-6">
        <p>{t('help.unavailable')}</p>
      </main>
    );
  }

  const shown = (articles ?? []).filter((a) => query.trim() === '' || matches(a, query.trim()));

  return (
    <main className="mx-auto w-full max-w-3xl p-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('help.title')}</h1>
      <p className="mt-2 text-on-surface-variant">{t('help.intro')}</p>

      <div className="mt-6 max-w-md">
        <Label htmlFor={searchId}>{t('help.search')}</Label>
        <Input
          id={searchId}
          type="search"
          className="mt-1"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {isError ? <p className="mt-6">{t('help.loadFailed')}</p> : null}
      {isPending ? <p className="mt-6">{t('common.loading')}</p> : null}
      {articles && shown.length === 0 ? (
        <p className="mt-6" role="status">
          {t('help.noResults')}
        </p>
      ) : null}

      {HELP_GROUPS.map((group) => {
        const inGroup = shown.filter((a) => a.group === group);
        if (inGroup.length === 0) return null;
        return (
          <section key={group} className="mt-8" aria-labelledby={`help-group-${group}`}>
            <h2 id={`help-group-${group}`} className="text-lg font-semibold">
              {t(`help.groups.${group}`)}
            </h2>
            <ul className="mt-2 space-y-1">
              {inGroup.map((a) => (
                <li key={a.slug}>
                  <Link
                    to="/help/$slug"
                    params={{ slug: a.slug }}
                    // A whole row to tap on a touch screen.
                    className="text-primary underline pointer-coarse:flex pointer-coarse:min-h-11 pointer-coarse:items-center"
                  >
                    {a.title}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
