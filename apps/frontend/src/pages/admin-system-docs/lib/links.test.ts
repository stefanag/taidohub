import { describe, expect, it } from 'vitest';

import { REPO_URL, resolveLink, resolveRepoPath, slugify } from './links.js';

const docs = new Set(['README.md', 'docs/local-database.md', 'deploy/hetzner/README.md']);
const isDocument = (path: string): boolean => docs.has(path);

describe('resolveRepoPath', () => {
  it('resolves relative to the document, with . and ..', () => {
    expect(resolveRepoPath('docs/a.md', './b.md')).toBe('docs/b.md');
    expect(resolveRepoPath('docs/superpowers/specs/x.md', '../../local-database.md')).toBe(
      'docs/local-database.md',
    );
    expect(resolveRepoPath('README.md', 'deploy/hetzner/README.md')).toBe(
      'deploy/hetzner/README.md',
    );
    expect(resolveRepoPath('docs/a.md', '/README.md')).toBe('README.md');
  });

  it('returns null for a path that leaves the repository', () => {
    expect(resolveRepoPath('README.md', '../outside.md')).toBeNull();
  });
});

describe('resolveLink', () => {
  it('keeps links to bundled documents in the app, with their anchor', () => {
    expect(resolveLink('README.md', 'docs/local-database.md', isDocument)).toEqual({
      kind: 'document',
      path: 'docs/local-database.md',
    });
    expect(resolveLink('deploy/hetzner/PROMOTE.md', 'README.md#backups', isDocument)).toEqual({
      kind: 'document',
      path: 'deploy/hetzner/README.md',
      hash: 'backups',
    });
  });

  it('sends other repository files to GitHub', () => {
    expect(resolveLink('README.md', 'apps/web-e2e/README.md', isDocument)).toEqual({
      kind: 'repo',
      href: `${REPO_URL}/blob/main/apps/web-e2e/README.md`,
    });
  });

  it('leaves external links and anchors alone', () => {
    expect(resolveLink('README.md', 'https://pnpm.io', isDocument)).toEqual({
      kind: 'external',
      href: 'https://pnpm.io',
    });
    expect(resolveLink('README.md', 'mailto:a@example.com', isDocument).kind).toBe('external');
    expect(resolveLink('README.md', '#4-quick-start', isDocument)).toEqual({
      kind: 'anchor',
      hash: '4-quick-start',
    });
  });
});

describe('slugify', () => {
  it('makes GitHub-style heading anchors', () => {
    expect(slugify('4. Quick start (local dev)')).toBe('4-quick-start-local-dev');
    expect(slugify('`@repo/contracts`: the boundary')).toBe('repocontracts-the-boundary');
    expect(slugify('Åtgärder & drift')).toBe('åtgärder--drift');
  });
});
