import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HelpPanel } from './HelpPanel.js';

import i18n from '@/i18n';
import { DEFAULT_FLAGS, FeatureFlagsProvider } from '@/shared/lib/feature-flags';

const pathname = vi.fn(() => '/progression');
vi.mock('@tanstack/react-router', async (orig) => {
  const actual = await orig<typeof import('@tanstack/react-router')>();
  return {
    ...actual,
    Link: ({
      to,
      children,
      ...rest
    }: { to: string; children: React.ReactNode } & Record<string, unknown>) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
    useRouterState: (opts: { select: (s: { location: { pathname: string } }) => string }) =>
      opts.select({ location: { pathname: pathname() } }),
  };
});

function renderPanel(enabled = true) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <FeatureFlagsProvider flags={{ ...DEFAULT_FLAGS, help: enabled }}>
        <I18nextProvider i18n={i18n}>
          <HelpPanel />
        </I18nextProvider>
      </FeatureFlagsProvider>
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
  pathname.mockReturnValue('/progression');
});

describe('<HelpPanel>', () => {
  it('opens the article for the page you are on', async () => {
    renderPanel();
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    const panel = await screen.findByTestId('help-panel');
    expect(await within(panel).findByRole('heading', { name: 'Progression' })).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'All help articles' })).toHaveAttribute(
      'href',
      '/help',
    );
  });

  it('opens the getting-started article on a page without its own', async () => {
    pathname.mockReturnValue('/no-article-here');
    renderPanel();
    await userEvent.click(screen.getByRole('button', { name: 'Help' }));
    const panel = await screen.findByTestId('help-panel');
    expect(
      await within(panel).findByRole('heading', { name: 'Getting started' }),
    ).toBeInTheDocument();
  });

  it('shows a Swedish article with the unreviewed note', async () => {
    await i18n.changeLanguage('sv');
    renderPanel();
    await userEvent.click(screen.getByRole('button', { name: 'Hjälp' }));
    const panel = await screen.findByTestId('help-panel');
    expect(await within(panel).findByRole('heading', { name: 'Utveckling' })).toBeInTheDocument();
    expect(within(panel).getByText('Översättningen är inte granskad ännu.')).toBeInTheDocument();
  });

  it('is not shown while the help flag is off', () => {
    renderPanel(false);
    expect(screen.queryByRole('button', { name: 'Help' })).not.toBeInTheDocument();
  });
});
