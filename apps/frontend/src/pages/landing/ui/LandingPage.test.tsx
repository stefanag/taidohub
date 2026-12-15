import { render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

import { LandingPage } from './LandingPage.js';

import i18n from '@/i18n';

function renderIt() {
  return render(
    <I18nextProvider i18n={i18n}>
      <LandingPage />
    </I18nextProvider>,
  );
}

describe('<LandingPage>', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('leads with the club and offers to start or sign in', () => {
    renderIt();
    expect(
      screen.getByRole('heading', { level: 1, name: "Your club's taido – all in one place." }),
    ).toBeInTheDocument();
    const start = screen.getAllByRole('link', { name: /Get started|Create an account/ });
    expect(start.map((a) => a.getAttribute('href'))).toEqual(['/register', '/register']);
    expect(
      screen
        .getAllByRole('link', { name: 'Sign in' })
        .every((a) => a.getAttribute('href') === '/login'),
    ).toBe(true);
  });

  it('has a section for the club, the taidoka, grading day and trust, each linked', () => {
    renderIt();
    const nav = screen.getByRole('navigation', { name: 'Sections' });
    for (const [label, id] of [
      ['The club', 'club'],
      ['The taidoka', 'taidoka'],
      ['The grading', 'grading'],
      ['Trust', 'trust'],
    ] as const) {
      expect(within(nav).getByRole('link', { name: label })).toHaveAttribute('href', `#${id}`);
      expect(document.getElementById(id)).not.toBeNull();
    }
  });

  it('marks the example as an example', () => {
    renderIt();
    const example = screen.getByRole('figure', {
      name: "Example of a taidoka's way to the next rank",
    });
    expect(example).toHaveTextContent('An example of what a taidoka sees in the app.');
  });

  it('reads in Swedish too', async () => {
    await i18n.changeLanguage('sv');
    renderIt();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Hela klubbens taido – på ett ställe.' }),
    ).toBeInTheDocument();
  });
});
