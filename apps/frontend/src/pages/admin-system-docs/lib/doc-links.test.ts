import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { resolveRepoPath } from './links.js';

/**
 * The current documents must not link to files that are gone. History
 * (`docs/history/`, `docs/superpowers/`) is left as it was written, so it may
 * point at files that have since moved or been removed.
 */
const ROOT = resolve(__dirname, '../../../../../..');

function markdownIn(dir: string): string[] {
  return readdirSync(join(ROOT, dir))
    .filter((f) => f.endsWith('.md'))
    .map((f) => (dir ? `${dir}/${f}` : f));
}

const CURRENT = [
  'README.md',
  'DESIGN.md',
  ...markdownIn('deploy/hetzner'),
  ...markdownIn('docs'),
  'docs/information-model/README.md',
];

function relativeLinks(markdown: string): string[] {
  const withoutCode = markdown.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  return [...withoutCode.matchAll(/\]\(([^)\s]+)\)/g)]
    .map((m) => m[1]!)
    .filter((href) => !/^[a-z][a-z0-9+.-]*:/i.test(href) && !href.startsWith('#'));
}

describe('links in the current documents', () => {
  it.each(CURRENT)('%s links only to files that exist', (doc) => {
    const broken = relativeLinks(readFileSync(join(ROOT, doc), 'utf8')).filter((href) => {
      const path = resolveRepoPath(doc, decodeURI(href.split('#')[0]!));
      if (path === null) return true;
      // The diagrams are rendered when the app is built.
      if (path.startsWith('docs/information-model/') && path.endsWith('.svg')) return false;
      return !existsSync(join(ROOT, path));
    });
    expect(broken).toEqual([]);
  });
});
