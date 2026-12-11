import {
  findArticleMeta,
  HELP_ARTICLES,
  type HelpArticleMeta,
  type HelpGroup,
  type HelpLanguage,
} from '../model/catalog.js';

/** Loaded lazily: each language's articles are fetched when first needed. */
const sources = import.meta.glob<string>('../content/*/*.md', {
  query: '?raw',
  import: 'default',
});

export interface HelpArticle {
  slug: string;
  group: HelpGroup;
  title: string;
  /** Markdown without the title line. */
  body: string;
  /** The language shown, which is English when no translation exists. */
  language: HelpLanguage;
  /** No translation in the asked language: English is shown instead. */
  fallback: boolean;
  /** A translation that has not been reviewed yet. */
  unreviewed: boolean;
}

/** Splits `# Title` from the rest of the article. */
export function parseArticle(markdown: string): { title: string; body: string } {
  const [first = '', ...rest] = markdown.replace(/^\uFEFF/, '').split('\n');
  return { title: first.replace(/^#\s+/, '').trim(), body: rest.join('\n').trim() };
}

async function read(slug: string, language: HelpLanguage): Promise<string | undefined> {
  const load = sources[`../content/${language}/${slug}.md`];
  return load ? load() : undefined;
}

async function loadOne(meta: HelpArticleMeta, language: HelpLanguage): Promise<HelpArticle> {
  const own = await read(meta.slug, language);
  const markdown = own ?? (await read(meta.slug, 'en'));
  if (markdown === undefined) throw new Error(`help article ${meta.slug} has no English text`);
  const shown: HelpLanguage = own === undefined ? 'en' : language;
  return {
    slug: meta.slug,
    group: meta.group,
    ...parseArticle(markdown),
    language: shown,
    fallback: shown !== language,
    unreviewed: shown !== 'en' && !meta.reviewed[shown],
  };
}

/** Every article in `language`, in catalogue order. */
export function loadArticles(language: HelpLanguage): Promise<HelpArticle[]> {
  return Promise.all(HELP_ARTICLES.map((meta) => loadOne(meta, language)));
}

/** One article in `language`, or undefined for an unknown slug. */
export async function loadArticle(
  slug: string,
  language: HelpLanguage,
): Promise<HelpArticle | undefined> {
  const meta = findArticleMeta(slug);
  return meta ? loadOne(meta, language) : undefined;
}
