/**
 * The help articles: one Markdown file per article and language under
 * `../content/<language>/<slug>.md`, whose first line is `# <title>`.
 *
 * `reviewed` records which translations have been approved. An unreviewed
 * translation is shown with a note; a missing one falls back to English.
 * Approving a translation is a change here.
 *
 * `paths` ties an article to the pages whose help panel opens it: the
 * article whose path is the longest prefix of the current page wins.
 */
export type HelpLanguage = 'en' | 'sv' | 'fi';

export const HELP_LANGUAGES: readonly HelpLanguage[] = ['en', 'sv', 'fi'];

/** The sidebar group an article belongs to, plus `start` for the overview. */
export type HelpGroup = 'start' | 'training' | 'teaching' | 'club' | 'federation' | 'system';

export const HELP_GROUPS: readonly HelpGroup[] = [
  'start',
  'training',
  'teaching',
  'club',
  'federation',
  'system',
];

export interface HelpArticleMeta {
  slug: string;
  group: HelpGroup;
  paths: readonly string[];
  reviewed: Readonly<Record<HelpLanguage, boolean>>;
}

/** English written with the app; Swedish and Finnish are drafts until reviewed. */
const DRAFT = { en: true, sv: false, fi: false } as const;

export const HELP_ARTICLES: readonly HelpArticleMeta[] = [
  { slug: 'getting-started', group: 'start', paths: [], reviewed: DRAFT },
  { slug: 'install-app', group: 'start', paths: [], reviewed: DRAFT },
  { slug: 'dashboard', group: 'training', paths: ['/dashboard'], reviewed: DRAFT },
  { slug: 'progression', group: 'training', paths: ['/progression'], reviewed: DRAFT },
  { slug: 'grading-history', group: 'training', paths: ['/grading-history'], reviewed: DRAFT },
  { slug: 'techniques', group: 'training', paths: ['/techniques'], reviewed: DRAFT },
  { slug: 'patterns', group: 'training', paths: ['/patterns'], reviewed: DRAFT },
  { slug: 'training-log', group: 'training', paths: ['/training'], reviewed: DRAFT },
  { slug: 'self-test', group: 'training', paths: ['/self-test'], reviewed: DRAFT },
  { slug: 'gradings', group: 'training', paths: ['/gradings'], reviewed: DRAFT },
  {
    slug: 'profile-and-account',
    group: 'training',
    paths: ['/profile', '/settings', '/my-data'],
    reviewed: DRAFT,
  },
  { slug: 'students', group: 'teaching', paths: ['/students'], reviewed: DRAFT },
  {
    slug: 'grading-conditions',
    group: 'teaching',
    paths: ['/gradings/conditions'],
    reviewed: DRAFT,
  },
  {
    slug: 'requirements',
    group: 'teaching',
    paths: ['/admin/requirement-sets', '/admin/rank-requirements'],
    reviewed: DRAFT,
  },
  { slug: 'my-organisation', group: 'club', paths: ['/my-organisation'], reviewed: DRAFT },
  { slug: 'grading-report', group: 'club', paths: ['/admin/grading-results'], reviewed: DRAFT },
  {
    slug: 'terms-and-privacy',
    group: 'club',
    paths: ['/admin/legal-documents'],
    reviewed: DRAFT,
  },
  { slug: 'pending-operations', group: 'club', paths: ['/pending-operations'], reviewed: DRAFT },
  {
    slug: 'quotes',
    group: 'club',
    paths: ['/club/quotes', '/admin/quotes'],
    reviewed: DRAFT,
  },
  {
    slug: 'grading-examiners',
    group: 'federation',
    paths: ['/admin/grading-examiners'],
    reviewed: DRAFT,
  },
  { slug: 'users', group: 'system', paths: ['/admin/users'], reviewed: DRAFT },
  { slug: 'organisations', group: 'system', paths: ['/admin/organisations'], reviewed: DRAFT },
  {
    slug: 'catalogue',
    group: 'system',
    paths: ['/admin/belt-catalog', '/admin/techniques', '/admin/patterns', '/admin/labels'],
    reviewed: DRAFT,
  },
  {
    slug: 'system-tools',
    group: 'system',
    paths: ['/admin/feature-flags', '/admin/statistics', '/admin/audit-log', '/admin/system-docs'],
    reviewed: DRAFT,
  },
];

/** The article for the overview, shown where no page-specific one exists. */
export const START_ARTICLE = 'getting-started';

export function findArticleMeta(slug: string): HelpArticleMeta | undefined {
  return HELP_ARTICLES.find((a) => a.slug === slug);
}

/** The article for a page: the one with the longest matching path, else the overview. */
export function articleForPath(pathname: string): HelpArticleMeta {
  let best: { meta: HelpArticleMeta; length: number } | undefined;
  for (const meta of HELP_ARTICLES) {
    for (const path of meta.paths) {
      const matches = pathname === path || pathname.startsWith(`${path}/`);
      if (matches && path.length > (best?.length ?? 0)) best = { meta, length: path.length };
    }
  }
  return best?.meta ?? findArticleMeta(START_ARTICLE)!;
}

/** The UI language as one of the help languages; anything else reads English. */
export function helpLanguage(language: string): HelpLanguage {
  const base = language.slice(0, 2);
  return base === 'sv' || base === 'fi' ? base : 'en';
}
