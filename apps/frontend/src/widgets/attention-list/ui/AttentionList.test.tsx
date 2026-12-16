import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AttentionList } from './AttentionList.js';

import type { AttentionItem } from '@repo/contracts/dashboard';

import i18n from '@/i18n';

const s = vi.hoisted(() => ({ items: [] as AttentionItem[] }));
vi.mock('@/entities/attention', () => ({
  useAttentionQuery: () => ({ data: { items: s.items } }),
}));
vi.mock('@/features/review-join-requests', () => ({
  JoinRequestsReview: () => <div data-testid="join-requests-review" />,
}));
vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    className,
  }: {
    children: React.ReactNode;
    to: string;
    className?: string;
  }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));

function renderList() {
  return render(
    <I18nextProvider i18n={i18n}>
      <AttentionList />
    </I18nextProvider>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
  s.items = [];
});

describe('<AttentionList>', () => {
  it('renders nothing when nothing needs attention', () => {
    const { container } = renderList();
    expect(container).toBeEmptyDOMElement();
  });

  it('lists each item with its count and a link to where it is handled', () => {
    s.items = [
      { kind: 'joinRequests', count: 1, href: '/dashboard#join-requests', date: null },
      { kind: 'protocolsToApprove', count: 3, href: '/gradings', date: null },
    ];
    renderList();
    expect(screen.getByRole('heading', { name: 'Needs attention' })).toBeInTheDocument();
    expect(screen.getByText('2 tasks')).toBeInTheDocument();
    expect(screen.getByText('1 person wants to join the club.')).toBeInTheDocument();
    expect(
      screen.getByText('3 protocols await your approval as head examiner.'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('attention-protocolsToApprove').querySelector('a')).toHaveAttribute(
      'href',
      '/gradings',
    );
    expect(screen.getByTestId('join-requests-review')).toBeInTheDocument();
  });

  it('names the date of an upcoming grading', () => {
    s.items = [{ kind: 'upcomingGrading', count: 5, href: '/gradings/e1', date: '2027-01-20' }];
    renderList();
    expect(screen.getByText(/^Grading .*2027/)).toBeInTheDocument();
    expect(screen.getByText('5 taidokas enrolled.')).toBeInTheDocument();
  });
});
