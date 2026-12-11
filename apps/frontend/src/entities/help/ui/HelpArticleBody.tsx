import { Link } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

import { type HelpArticle } from '../api/articles.js';

/**
 * Article headings start one level below the page's own: `##` in the
 * Markdown becomes an h3 under the article title's h2, so the page outline
 * stays in order for screen readers.
 */
const components: Components = {
  h1: ({ children }) => <h3 className="mt-6 text-base font-semibold">{children}</h3>,
  h2: ({ children }) => <h3 className="mt-6 text-base font-semibold">{children}</h3>,
  h3: ({ children }) => <h4 className="mt-4 text-sm font-semibold">{children}</h4>,
  p: ({ children }) => <p className="mt-3 leading-relaxed">{children}</p>,
  ul: ({ children }) => <ul className="mt-3 list-disc space-y-1 pl-6">{children}</ul>,
  ol: ({ children }) => <ol className="mt-3 list-decimal space-y-1 pl-6">{children}</ol>,
  a: ({ href, children }) =>
    href?.startsWith('/') ? (
      <Link to={href} className="text-primary underline">
        {children}
      </Link>
    ) : (
      <a href={href} className="text-primary underline" rel="noreferrer" target="_blank">
        {children}
      </a>
    ),
};

/**
 * The body of a help article, with a note when it is shown in English or
 * when its translation has not been reviewed. The caller renders the title.
 */
export function HelpArticleBody({ article }: { article: HelpArticle }): React.ReactElement {
  const { t } = useTranslation();
  return (
    <div lang={article.language} data-testid="help-article-body">
      {article.fallback ? (
        <p className="rounded-md bg-surface-container-low px-3 py-2 text-sm text-on-surface-variant">
          {t('help.englishOnly')}
        </p>
      ) : article.unreviewed ? (
        <p className="rounded-md bg-surface-container-low px-3 py-2 text-sm text-on-surface-variant">
          {t('help.unreviewed')}
        </p>
      ) : null}
      <Markdown remarkPlugins={[remarkGfm]} components={components} skipHtml>
        {article.body}
      </Markdown>
    </div>
  );
}
