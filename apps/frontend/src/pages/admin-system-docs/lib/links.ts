/**
 * Where a link or image in a document points, so the page can keep links
 * between documents inside the app and send everything else to GitHub.
 */

export const REPO_URL = 'https://github.com/stefanag/taidohub';

export type ResolvedLink =
  | { kind: 'external'; href: string }
  | { kind: 'anchor'; hash: string }
  | { kind: 'document'; path: string; hash?: string }
  | { kind: 'repo'; href: string };

/**
 * Resolves `href` against the document at `fromPath` to a repo-relative path,
 * `..` and `.` included. Returns null when the link leaves the repository.
 */
export function resolveRepoPath(fromPath: string, href: string): string | null {
  const base = href.startsWith('/') ? [] : fromPath.split('/').slice(0, -1);
  const parts = [...base];
  for (const segment of href.replace(/^\/+/, '').split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      if (parts.length === 0) return null;
      parts.pop();
    } else {
      parts.push(segment);
    }
  }
  return parts.join('/');
}

export function resolveLink(
  fromPath: string,
  href: string,
  isDocument: (path: string) => boolean,
): ResolvedLink {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return { kind: 'external', href };
  if (href.startsWith('#')) return { kind: 'anchor', hash: href.slice(1) };

  const [target = '', hash] = href.split('#', 2);
  const path = resolveRepoPath(fromPath, decodeURI(target));
  if (path === null) return { kind: 'external', href };
  if (isDocument(path)) return hash ? { kind: 'document', path, hash } : { kind: 'document', path };
  return { kind: 'repo', href: `${REPO_URL}/blob/main/${path}${hash ? `#${hash}` : ''}` };
}

/** GitHub-style heading anchors, so `#section` links in the documents work. */
export function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}
