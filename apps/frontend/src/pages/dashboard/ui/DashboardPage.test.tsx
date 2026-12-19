import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DashboardPage } from './DashboardPage';

// The cards are tested on their own; here only the page's composition counts.
vi.mock('@/features/next-rank-card', () => ({
  RankStatusCard: () => <div data-testid="rank-status-card" />,
  PracticeReminders: () => <div data-testid="practice-reminders" />,
}));
vi.mock('@/features/quote-card', () => ({ QuoteCard: () => <div data-testid="quote-card" /> }));
vi.mock('@/features/join-club', () => ({ JoinClubButton: () => null }));
vi.mock('@/widgets/attention-list', () => ({
  AttentionList: () => <div data-testid="attention-list" />,
}));
vi.mock('@/widgets/next-grading-card', () => ({ NextGradingCard: () => null }));
vi.mock('./GuestGradingClaims.js', () => ({ GuestGradingClaims: () => null }));
vi.mock('@/features/training-goal', () => ({
  TrainingGoalCard: () => <div data-testid="training-goal-card" />,
}));
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));

const state = vi.hoisted(() => ({
  memberships: { isSuccess: true, data: [{ role: 'student' }] } as {
    isSuccess: boolean;
    data: { role: string }[];
  },
  name: 'Anna Andersson' as string | undefined,
  trainingLog: true,
}));
vi.mock('@/entities/me', () => ({
  useMyMembershipsQuery: () => state.memberships,
  useSession: () => ({ data: state.name ? { user: { name: state.name } } : null }),
}));
vi.mock('@/shared/lib/feature-flags', () => ({
  useFeatureFlag: (code: string) => (code === 'training-log' ? state.trainingLog : false),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      opts?.name ? `${key}:${String(opts.name)}` : key,
    i18n: { language: 'sv' },
  }),
}));

describe('DashboardPage', () => {
  it('greets the user by first name', () => {
    render(<DashboardPage />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('dashboard.greeting:Anna');
  });

  it('falls back to the page title without a name', () => {
    state.name = undefined;
    render(<DashboardPage />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('dashboard.title');
    state.name = 'Anna Andersson';
  });

  it('shows the status, quote, attention and training sections', () => {
    render(<DashboardPage />);
    expect(screen.getByTestId('rank-status-card')).toBeInTheDocument();
    expect(screen.getByTestId('quote-card')).toBeInTheDocument();
    expect(screen.getByTestId('attention-list')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'dashboard.training.title' })).toBeInTheDocument();
  });

  it('links to logging a session only with the training log on', () => {
    render(<DashboardPage />);
    expect(screen.getByRole('link', { name: 'dashboard.logSession' })).toHaveAttribute(
      'href',
      '/training',
    );
  });

  it('hides the log link with the training log off', () => {
    state.trainingLog = false;
    render(<DashboardPage />);
    expect(screen.queryByRole('link', { name: 'dashboard.logSession' })).not.toBeInTheDocument();
    state.trainingLog = true;
  });

  it('tells a user without a club that their gradings are self-reported', () => {
    state.memberships = { isSuccess: true, data: [] };
    render(<DashboardPage />);
    expect(screen.getByRole('note')).toHaveTextContent('dashboard.withoutClub');
  });

  it('says nothing about clubs to club members', () => {
    state.memberships = { isSuccess: true, data: [{ role: 'student' }] };
    render(<DashboardPage />);
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });
});
