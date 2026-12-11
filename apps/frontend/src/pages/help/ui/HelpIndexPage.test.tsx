import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HelpArticlePage } from './HelpArticlePage.js';
import { HelpIndexPage } from './HelpIndexPage.js';

import i18n from '@/i18n';
import { DEFAULT_FLAGS, FeatureFlagsProvider } from '@/shared/lib/feature-flags';

vi.mock('@tanstack/react-router', async (orig) => {
  const actual = await orig<typeof import('@tanstack/react-router')>();
  return {
    ...actual,
    Link: ({
      to,
      params,
      children,
      ...rest
    }: { to: string; params?: { slug: string }; children: React.ReactNode } & Record<
      string,
      unknown
    >) => (
      <a href={to.replace('$slug', params?.slug ?? '')} {...rest}>
        {children}
      </a>
    ),
  };
});

function renderWith(node: React.ReactNode, enabled = true) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <FeatureFlagsProvider flags={{ ...DEFAULT_FLAGS, help: enabled }}>
        <I18nextProvider i18n={i18n}>{node}</I18nextProvider>
      </FeatureFlagsProvider>
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
});

describe('<HelpIndexPage>', () => {
  it('lists the articles in groups, linked to their pages', async () => {
    renderWith(<HelpIndexPage />);
    const start = await screen.findByRole('region', { name: 'Getting started' });
    expect(within(start).getByRole('link', { name: 'Getting started' })).toHaveAttribute(
      'href',
      '/help/getting-started',
    );
    const training = screen.getByRole('region', { name: 'My training' });
    expect(within(training).getAllByRole('link')).toHaveLength(9);
  });

  it('searches titles and text', async () => {
    renderWith(<HelpIndexPage />);
    await screen.findByRole('region', { name: 'My training' });
    await userEvent.type(screen.getByLabelText('Search the help'), 'flashcards');
    expect(screen.getAllByRole('link').map((l) => l.textContent)).toEqual(['Self-test']);
    await userEvent.clear(screen.getByLabelText('Search the help'));
    await userEvent.type(screen.getByLabelText('Search the help'), 'zzzz');
    expect(screen.getByRole('status')).toHaveTextContent('No article matches the search.');
  });

  it('says so while the help flag is off', () => {
    renderWith(<HelpIndexPage />, false);
    expect(screen.getByText('Help is not available yet.')).toBeInTheDocument();
  });
});

describe('<HelpArticlePage>', () => {
  it('shows one article', async () => {
    renderWith(<HelpArticlePage slug="self-test" />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Self-test' })).toBeInTheDocument();
  });

  it('says when an article does not exist', async () => {
    renderWith(<HelpArticlePage slug="nope" />);
    expect(await screen.findByText('The article could not be found.')).toBeInTheDocument();
  });
});
