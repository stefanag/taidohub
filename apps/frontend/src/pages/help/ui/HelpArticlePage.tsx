import { Link } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { HelpArticleBody, useHelpArticle } from '@/entities/help';
import { useFeatureFlag } from '@/shared/lib/feature-flags';

/** `/help/<slug>`: one help article. Public, like the help index. */
export function HelpArticlePage({ slug }: { slug: string }): React.ReactElement {
  const { t, i18n } = useTranslation();
  const enabled = useFeatureFlag('help');
  const {
    data: article,
    isPending,
    isError,
  } = useHelpArticle(enabled ? slug : undefined, i18n.language);

  return (
    <main className="mx-auto w-full max-w-3xl p-6">
      <Link to="/help" className="text-sm text-primary underline">
        {t('help.allArticles')}
      </Link>
      {!enabled ? (
        <p className="mt-6">{t('help.unavailable')}</p>
      ) : article ? (
        <article className="mt-4">
          <h1 className="text-2xl font-semibold tracking-tight" lang={article.language}>
            {article.title}
          </h1>
          <div className="mt-2">
            <HelpArticleBody article={article} />
          </div>
        </article>
      ) : isError ? (
        <p className="mt-6">{t('help.loadFailed')}</p>
      ) : isPending ? (
        <p className="mt-6">{t('common.loading')}</p>
      ) : (
        <p className="mt-6">{t('help.notFound')}</p>
      )}
    </main>
  );
}
