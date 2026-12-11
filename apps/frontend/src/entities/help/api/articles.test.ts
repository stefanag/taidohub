import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { HELP_ARTICLES, HELP_LANGUAGES } from '../model/catalog.js';

import { loadArticle, loadArticles, parseArticle } from './articles.js';

const CONTENT = join(__dirname, '..', 'content');

describe('the help articles', () => {
  it('exist for every article in English, Swedish and Finnish, with a title and a body', () => {
    for (const language of HELP_LANGUAGES) {
      for (const { slug } of HELP_ARTICLES) {
        const file = join(CONTENT, language, `${slug}.md`);
        const { title, body } = parseArticle(readFileSync(file, 'utf8'));
        expect(readFileSync(file, 'utf8').startsWith('# '), file).toBe(true);
        expect(title.length, file).toBeGreaterThan(2);
        expect(body.length, file).toBeGreaterThan(40);
      }
    }
  });

  it('has no file that the catalogue does not list', () => {
    const slugs = HELP_ARTICLES.map((a) => `${a.slug}.md`).sort();
    for (const language of HELP_LANGUAGES) {
      expect(readdirSync(join(CONTENT, language)).sort(), language).toEqual(slugs);
    }
  });

  it('keeps raw HTML out of the articles (the renderer skips it)', () => {
    for (const language of HELP_LANGUAGES) {
      for (const { slug } of HELP_ARTICLES) {
        const text = readFileSync(join(CONTENT, language, `${slug}.md`), 'utf8');
        expect(/<[a-z]/i.test(text), `${language}/${slug}`).toBe(false);
      }
    }
  });
});

describe('loadArticle', () => {
  it('loads an article in the asked language and marks an unreviewed translation', async () => {
    const sv = await loadArticle('progression', 'sv');
    expect(sv).toMatchObject({
      title: 'Utveckling',
      language: 'sv',
      fallback: false,
      unreviewed: true,
    });
    const en = await loadArticle('progression', 'en');
    expect(en).toMatchObject({ title: 'Progression', language: 'en', unreviewed: false });
    expect(en?.body.startsWith('Progression shows')).toBe(true);
  });

  it('answers undefined for an unknown article', async () => {
    await expect(loadArticle('no-such-article', 'en')).resolves.toBeUndefined();
  });

  it('loads every article in catalogue order', async () => {
    const all = await loadArticles('fi');
    expect(all.map((a) => a.slug)).toEqual(HELP_ARTICLES.map((a) => a.slug));
  });
});

describe('parseArticle', () => {
  it('splits the title line from the body', () => {
    expect(parseArticle('# Title\n\nText.\n')).toEqual({ title: 'Title', body: 'Text.' });
  });
});
