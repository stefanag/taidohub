import { Link } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

import { diagramUrl, hasDocument, loadDiagramSource } from '../lib/catalog.js';
import { REPO_URL, resolveLink, resolveRepoPath, slugify } from '../lib/links.js';

interface MarkdownDocumentProps {
  /** Repo-relative path of the document; relative links and images resolve against it. */
  path: string;
  source: string;
}

interface HastNode {
  type: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const textOf = (node: HastNode): string =>
  node.type === 'text' ? (node.value ?? '') : (node.children ?? []).map(textOf).join('');

/**
 * Gives every heading a GitHub-style id (`-1`, `-2` for repeats), so `#section`
 * links in the documents work. A rehype step rather than a counter in the
 * heading component, which would count again on every render.
 */
function rehypeHeadingIds() {
  return (tree: HastNode): void => {
    const used = new Map<string, number>();
    const walk = (node: HastNode): void => {
      if (node.type === 'element' && /^h[1-6]$/.test(node.tagName ?? '')) {
        const base = slugify(textOf(node));
        const n = used.get(base) ?? 0;
        used.set(base, n + 1);
        node.properties = { ...node.properties, id: n === 0 ? base : `${base}-${n}` };
      }
      node.children?.forEach(walk);
    };
    walk(tree);
  };
}

/**
 * An information-model diagram missing from this build (the SVGs are rendered
 * when the app is built): shows its PlantUML source instead.
 */
function DiagramSource({ svgPath, alt }: { svgPath: string; alt: string }): React.ReactElement {
  const { t } = useTranslation();
  const [source, setSource] = React.useState<string | null>(null);
  React.useEffect(() => {
    let live = true;
    void loadDiagramSource(svgPath)?.then((text) => {
      if (live) setSource(text);
    });
    return () => {
      live = false;
    };
  }, [svgPath]);
  return (
    <figure className="my-4 rounded-md border border-outline-variant p-4">
      <figcaption className="text-sm text-on-surface-variant">
        {t('admin.systemDocs.diagramNotRendered', { name: alt })}
      </figcaption>
      {source ? (
        <pre className="mt-3 max-h-96 overflow-auto rounded bg-surface-container-low p-3 text-xs">
          <code>{source}</code>
        </pre>
      ) : null}
    </figure>
  );
}

/**
 * Renders one repository Markdown document. Raw HTML in the Markdown is
 * skipped, not rendered. Links to other bundled documents stay in the app,
 * and links to other repo files go to GitHub.
 */
export function MarkdownDocument({ path, source }: MarkdownDocumentProps): React.ReactElement {
  const components = React.useMemo<Components>(() => {
    const heading = (Tag: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6', className: string) =>
      function Heading({
        id,
        children,
      }: {
        id?: string | undefined;
        children?: React.ReactNode;
      }): React.ReactElement {
        return (
          <Tag id={id} className={`scroll-mt-4 ${className}`}>
            {children}
          </Tag>
        );
      };

    return {
      h1: heading('h1', 'mb-4 text-2xl font-semibold tracking-tight'),
      h2: heading('h2', 'mb-3 mt-8 border-b border-outline-variant pb-1 text-xl font-semibold'),
      h3: heading('h3', 'mb-2 mt-6 text-lg font-semibold'),
      h4: heading('h4', 'mb-2 mt-4 font-semibold'),
      h5: heading('h5', 'mb-2 mt-4 text-sm font-semibold'),
      h6: heading('h6', 'mb-2 mt-4 text-sm font-semibold text-on-surface-variant'),
      p: ({ children }) => <p className="my-3 leading-relaxed">{children}</p>,
      ul: ({ children }) => <ul className="my-3 list-disc space-y-1 pl-6">{children}</ul>,
      ol: ({ children }) => <ol className="my-3 list-decimal space-y-1 pl-6">{children}</ol>,
      blockquote: ({ children }) => (
        <blockquote className="my-4 border-l-4 border-outline-variant pl-4 text-on-surface-variant">
          {children}
        </blockquote>
      ),
      hr: () => <hr className="my-6 border-outline-variant" />,
      pre: ({ children }) => (
        <pre className="my-4 overflow-x-auto rounded-md bg-surface-container-low p-4 text-sm">
          {children}
        </pre>
      ),
      code: ({ className, children }) => (
        <code
          className={
            className
              ? `${className} font-mono`
              : 'rounded bg-surface-container-low px-1 font-mono text-[0.9em] break-words'
          }
        >
          {children}
        </code>
      ),
      table: ({ children }) => (
        <div className="my-4 overflow-x-auto">
          <table className="w-full border-collapse text-sm">{children}</table>
        </div>
      ),
      th: ({ children, style }) => (
        <th
          style={style}
          className="border border-outline-variant bg-surface-container-low px-3 py-1.5 text-left font-semibold"
        >
          {children}
        </th>
      ),
      td: ({ children, style }) => (
        <td style={style} className="border border-outline-variant px-3 py-1.5 align-top">
          {children}
        </td>
      ),
      a: ({ href = '', children }) => {
        const link = resolveLink(path, href, hasDocument);
        const className = 'text-primary-strong underline underline-offset-2 break-words';
        switch (link.kind) {
          case 'anchor':
            return (
              <a href={`#${link.hash}`} className={className}>
                {children}
              </a>
            );
          case 'document':
            return (
              <Link
                to="/admin/system-docs"
                search={{ doc: link.path }}
                {...(link.hash ? { hash: link.hash } : {})}
                className={className}
              >
                {children}
              </Link>
            );
          default:
            return (
              <a href={link.href} target="_blank" rel="noreferrer" className={className}>
                {children}
              </a>
            );
        }
      },
      img: ({ src, alt = '' }) => {
        if (typeof src !== 'string' || src === '') return null;
        if (/^[a-z][a-z0-9+.-]*:/i.test(src)) {
          return <img src={src} alt={alt} className="my-4 max-w-full" />;
        }
        const target = resolveRepoPath(path, src);
        if (target === null) return null;
        const url = diagramUrl(target);
        if (url) {
          return (
            <a href={url} target="_blank" rel="noreferrer" className="my-4 block">
              <img
                src={url}
                alt={alt}
                className="max-w-full rounded-md border border-outline-variant bg-white p-2"
              />
            </a>
          );
        }
        if (target.startsWith('docs/information-model/') && target.endsWith('.svg')) {
          return <DiagramSource svgPath={target} alt={alt} />;
        }
        return (
          <img
            src={`${REPO_URL.replace('github.com', 'raw.githubusercontent.com')}/main/${target}`}
            alt={alt}
            className="my-4 max-w-full"
          />
        );
      },
    };
  }, [path]);

  return (
    <article className="min-w-0 text-on-surface">
      <Markdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHeadingIds]}
        skipHtml
        components={components}
      >
        {source}
      </Markdown>
    </article>
  );
}
