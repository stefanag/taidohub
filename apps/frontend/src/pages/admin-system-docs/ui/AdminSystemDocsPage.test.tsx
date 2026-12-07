import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { AdminSystemDocsPage } from './AdminSystemDocsPage.js';

// In-app links render as plain anchors carrying their target, so the tests
// can see where a link goes without a router.
vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    search,
    hash,
    className,
    'aria-current': ariaCurrent,
  }: {
    children: React.ReactNode;
    search?: { doc?: string };
    hash?: string;
    className?: string;
    'aria-current'?: 'page';
  }) => (
    <a
      href={`/admin/system-docs?doc=${search?.doc ?? ''}${hash ? `#${hash}` : ''}`}
      className={className}
      aria-current={ariaCurrent}
    >
      {children}
    </a>
  ),
}));

function renderPage(doc?: string): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AdminSystemDocsPage doc={doc} />
    </QueryClientProvider>,
  );
}

describe('AdminSystemDocsPage', () => {
  it('shows the README by default, with every section in the navigation', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'TaidoHub' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Documents' });
    const sections = [...nav.querySelectorAll('summary')].map((el) =>
      el.textContent?.replace(/\s*\(\d+\)$/, ''),
    );
    expect(sections).toEqual([
      'Overview',
      'Architecture',
      'Information model',
      'Operations',
      'History',
      'Specifications (history)',
      'Plans (history)',
    ]);
    // History is folded unless the open document is in it.
    const open = [...nav.querySelectorAll('details')].map((el) => el.open);
    expect(open).toEqual([true, true, true, true, false, false, false]);
    expect(within(nav).getByRole('link', { name: 'README' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('keeps links to other documents in the app and gives headings anchors', async () => {
    renderPage('README.md');
    const link = await screen.findByRole('link', { name: 'docs/local-database.md' });
    expect(link).toHaveAttribute('href', '/admin/system-docs?doc=docs/local-database.md');
    expect(screen.getByRole('heading', { name: '4. Quick start (local dev)' })).toHaveAttribute(
      'id',
      '4-quick-start-local-dev',
    );
    expect(screen.getByRole('link', { name: 'CLAUDE.md' })).toHaveAttribute(
      'href',
      'https://github.com/stefanag/taidohub/blob/main/CLAUDE.md',
    );
  });

  it('shows the information model, with the PlantUML source of a diagram this build lacks', async () => {
    renderPage('docs/information-model/README.md');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Information model' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Organisations and memberships' }),
    ).toBeInTheDocument();
    // Unit tests run without the rendered SVGs.
    expect(await screen.findAllByText(/is not rendered in this build/)).not.toHaveLength(0);
    expect(await screen.findByText(/@startuml organisations/)).toBeInTheDocument();
  });

  it('says so for a document that does not exist', () => {
    renderPage('docs/nope.md');
    expect(screen.getByRole('alert')).toHaveTextContent('There is no document docs/nope.md.');
  });
});
