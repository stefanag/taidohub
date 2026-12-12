import { describe, expect, it } from 'vitest';

import { articleForPath, HELP_ARTICLES, helpLanguage, START_ARTICLE } from './catalog.js';

describe('articleForPath', () => {
  it('finds the article for a page and for pages below it', () => {
    expect(articleForPath('/progression').slug).toBe('progression');
    expect(articleForPath('/gradings/abc/edit').slug).toBe('gradings');
    expect(articleForPath('/settings').slug).toBe('profile-and-account');
  });

  it('prefers the longest matching path, so role pages get their own article', () => {
    expect(articleForPath('/gradings/conditions').slug).toBe('grading-conditions');
    expect(articleForPath('/admin/rank-requirements').slug).toBe('requirements');
    expect(articleForPath('/admin/users').slug).toBe('users');
    expect(articleForPath('/admin/audit-log').slug).toBe('system-tools');
  });

  it('falls back to the getting-started article', () => {
    expect(articleForPath('/help').slug).toBe(START_ARTICLE);
    expect(articleForPath('/trainingsomething').slug).toBe(START_ARTICLE);
  });

  it('ties each page to at most one article', () => {
    const paths = HELP_ARTICLES.flatMap((a) => a.paths);
    expect(new Set(paths).size).toBe(paths.length);
  });
});

describe('helpLanguage', () => {
  it('reads Swedish and Finnish, and English for anything else', () => {
    expect(helpLanguage('sv')).toBe('sv');
    expect(helpLanguage('fi-FI')).toBe('fi');
    expect(helpLanguage('de')).toBe('en');
  });
});
