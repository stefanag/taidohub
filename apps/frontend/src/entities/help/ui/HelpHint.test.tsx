import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HelpHint } from './HelpHint.js';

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

function renderHint(enabled = true) {
  return render(
    <FeatureFlagsProvider flags={{ ...DEFAULT_FLAGS, help: enabled }}>
      <I18nextProvider i18n={i18n}>
        <HelpHint hint="hokeiGroups" topic="Hokei groups" article="progression" />
      </I18nextProvider>
    </FeatureFlagsProvider>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
});

describe('<HelpHint>', () => {
  it('is a named button that opens the hint and a link to the article', async () => {
    renderHint();
    await userEvent.click(screen.getByRole('button', { name: 'Help: Hokei groups' }));
    const hint = await screen.findByTestId('help-hint');
    expect(hint).toHaveTextContent('"Pick 2 of 5" means');
    expect(screen.getByRole('link', { name: 'Read more' })).toHaveAttribute(
      'href',
      '/help/progression',
    );
  });

  it('opens from the keyboard and closes with Escape', async () => {
    const user = userEvent.setup();
    renderHint();
    await user.tab();
    await user.keyboard('{Enter}');
    expect(await screen.findByTestId('help-hint')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('help-hint')).not.toBeInTheDocument();
  });

  it('is not shown while the help flag is off', () => {
    renderHint(false);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
