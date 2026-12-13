import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  catalog,
  DEFAULT_DOC,
  entryFor,
  hasDocument,
  HISTORY_SECTIONS,
  loadDocument,
  type DocSection,
} from '../lib/catalog.js';
import { REPO_URL } from '../lib/links.js';

// The Markdown renderer is only needed here, so it stays out of the main bundle.
const MarkdownDocument = React.lazy(() =>
  import('./MarkdownDocument.js').then((m) => ({ default: m.MarkdownDocument })),
);

interface AdminSystemDocsPageProps {
  /** `?doc=`: the repo-relative path of the document to show. */
  doc?: string | undefined;
  /** For tests; the bundled catalogue otherwise. */
  sections?: DocSection[];
}

/**
 * Sysadmin-only system documentation: the repository's Markdown documents
 * (README, design system, operations, architecture notes, specs and plans)
 * and the information model generated from the database schema, with its
 * PlantUML diagrams rendered inline. The documents are in English, as in the
 * repository; the page around them is translated.
 */
export function AdminSystemDocsPage({
  doc,
  sections = catalog,
}: AdminSystemDocsPageProps): React.ReactElement {
  const { t } = useTranslation();
  const path = doc ?? DEFAULT_DOC;
  const known = hasDocument(path);

  const query = useQuery({
    queryKey: ['system-docs', path],
    queryFn: () => loadDocument(path),
    enabled: known,
    staleTime: Infinity,
  });

  // Scroll to `#section` once the document is there, as a browser would on load.
  React.useEffect(() => {
    if (!query.data) return;
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView();
    else window.scrollTo({ top: 0 });
  }, [query.data, path]);

  return (
    <main className="container py-8">
      <h1 className="text-2xl font-semibold tracking-tight" data-tour="page-system-docs">
        {t('admin.systemDocs.title')}
      </h1>
      <p className="mt-1 text-on-surface-variant">{t('admin.systemDocs.intro')}</p>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <nav aria-label={t('admin.systemDocs.navLabel')} className="text-sm">
          {sections.map((section) => (
            <details
              key={section.id}
              open={section.docs.some((d) => d.path === path) || !HISTORY_SECTIONS.has(section.id)}
              className="mb-4"
            >
              <summary className="cursor-pointer font-semibold">
                {t(`admin.systemDocs.sections.${section.id}`)}{' '}
                <span className="font-normal text-on-surface-variant">({section.docs.length})</span>
              </summary>
              <ul className="mt-2 space-y-1">
                {section.docs.map((entry) => (
                  <li key={entry.path}>
                    <Link
                      to="/admin/system-docs"
                      search={{ doc: entry.path }}
                      aria-current={entry.path === path ? 'page' : undefined}
                      className={
                        entry.path === path
                          ? 'block rounded px-2 py-1 font-medium text-primary-strong bg-surface-container'
                          : 'block rounded px-2 py-1 hover:bg-surface-container-low'
                      }
                    >
                      {entry.label}
                      {entry.date ? (
                        <span className="block text-xs text-on-surface-variant">{entry.date}</span>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </nav>

        <section aria-label={entryFor(path).label} className="min-w-0">
          {!known ? (
            <p role="alert" className="text-error">
              {t('admin.systemDocs.notFound', { path })}
            </p>
          ) : query.isError ? (
            <p role="alert" className="text-error">
              {t('admin.systemDocs.loadFailed')}
            </p>
          ) : query.data === undefined ? (
            <p className="text-on-surface-variant">{t('common.loading')}</p>
          ) : (
            <React.Suspense
              fallback={<p className="text-on-surface-variant">{t('common.loading')}</p>}
            >
              <p className="mb-4 font-mono text-xs text-on-surface-variant">
                <a
                  href={`${REPO_URL}/blob/main/${path}`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-2"
                >
                  {path}
                </a>
              </p>
              <MarkdownDocument path={path} source={query.data} />
            </React.Suspense>
          )}
        </section>
      </div>
    </main>
  );
}
