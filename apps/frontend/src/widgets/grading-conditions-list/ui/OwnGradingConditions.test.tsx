import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OwnGradingConditionsSection } from './OwnGradingConditions.js';

import type { GradingConditionListItem } from '@/entities/grading-event';

import { DEFAULT_FLAGS, FeatureFlagsProvider } from '@/shared/lib/feature-flags';

const h = vi.hoisted(() => ({ items: [] as unknown[] }));
vi.mock('@/entities/grading-event', async (orig) => ({
  ...(await orig<object>()),
  useGradingConditionsQuery: () => ({ data: h.items, isPending: false, isError: false }),
  DeadlineBadge: ({ deadline }: { deadline: string }) => <span>{deadline}</span>,
}));
vi.mock('@tanstack/react-router', async (orig) => ({
  ...(await orig<object>()),
  Link: ({ children }: { children: React.ReactNode }) => <a href="/gradings/event">{children}</a>,
}));

const ITEM = {
  condition: {
    id: '11111111-1111-4111-8111-111111111111',
    description: 'Redo the second form',
    deadline: '2027-01-31',
    status: 'active',
    canResolve: false,
  },
  enrolmentId: '22222222-2222-4222-8222-222222222222',
  taidokaName: 'Anna',
  rank: { id: 'r1', nameSv: '3 kyu', nameEn: '3rd kyu', nameFi: '3. kyu' },
  event: {
    id: '33333333-3333-4333-8333-333333333333',
    date: '2026-12-01',
    title: 'Winter grading',
    organisation: { id: 'o1', nameSv: 'Klubben', nameEn: 'The club', nameFi: 'Seura' },
  },
} as unknown as GradingConditionListItem;

function renderIt(flag = true) {
  return render(
    <FeatureFlagsProvider flags={{ ...DEFAULT_FLAGS, 'grading-events': flag }}>
      <OwnGradingConditionsSection />
    </FeatureFlagsProvider>,
  );
}

beforeEach(() => {
  h.items = [ITEM];
});

describe('<OwnGradingConditionsSection>', () => {
  it('shows the open conditions with what to do and the deadline', () => {
    renderIt();
    expect(screen.getByRole('heading', { name: 'Your open conditions' })).toBeInTheDocument();
    expect(screen.getByText(/You passed with a condition/)).toBeInTheDocument();
    expect(screen.getByText('Redo the second form')).toBeInTheDocument();
    expect(screen.getByText('2027-01-31')).toBeInTheDocument();
    expect(screen.getByText('Winter grading')).toBeInTheDocument();
  });

  it('renders nothing without open conditions', () => {
    h.items = [];
    expect(renderIt().container).toBeEmptyDOMElement();
  });

  it('renders nothing with grading events turned off', () => {
    expect(renderIt(false).container).toBeEmptyDOMElement();
  });
});
