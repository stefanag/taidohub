import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import type * as React from 'react';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NextGradingCard } from './NextGradingCard.js';

import i18n from '@/i18n';
import { DEFAULT_FLAGS, FeatureFlagsProvider } from '@/shared/lib/feature-flags';

const next = vi.fn();

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a href="/gradings/x">{children}</a>,
}));
vi.mock('@/entities/grading-event', async (orig) => {
  const actual = await orig<typeof import('@/entities/grading-event')>();
  return { ...actual, useNextGradingEventQuery: () => next() };
});

const EVENT = {
  id: '33333333-3333-4333-8333-333333333333',
  organisation: {
    id: '44444444-4444-4444-8444-444444444444',
    type: 'national_federation',
    nameEn: 'Swedish Taido Federation',
    nameSv: 'Svenska Taidoförbundet',
    nameFi: 'Ruotsin Taidoliitto',
  },
  date: '2027-03-14',
  startsAt: '10:00',
  location: 'Stockholm',
  title: 'Spring grading',
  notes: null,
  enrolmentClosesOn: null,
  status: 'published',
  ranks: [],
  enrolmentOpen: true,
  myEnrolment: null,
  suggestedRankId: null,
  canEnrolSelf: false,
  canEnrolOthers: false,
  canManage: false,
  enrolmentCount: 0,
};

function renderCard(flag = true) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <FeatureFlagsProvider flags={{ ...DEFAULT_FLAGS, 'grading-events': flag }}>
        <I18nextProvider i18n={i18n}>
          <NextGradingCard />
        </I18nextProvider>
      </FeatureFlagsProvider>
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
  next.mockReturnValue({ data: { event: EVENT } });
});

describe('<NextGradingCard>', () => {
  it('renders nothing with the flag off or no grading coming up', () => {
    expect(renderCard(false).container).toBeEmptyDOMElement();
    next.mockReturnValue({ data: { event: null } });
    expect(renderCard().container).toBeEmptyDOMElement();
  });

  it('shows when, where and who organises the next grading', () => {
    renderCard();
    expect(screen.getByText('Next grading')).toBeInTheDocument();
    expect(screen.getByText('Spring grading')).toBeInTheDocument();
    expect(screen.getByText('Stockholm')).toBeInTheDocument();
    expect(screen.getByText('Organised by Swedish Taido Federation')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Show grading' })).toBeInTheDocument();
  });
});
