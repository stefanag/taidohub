import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RankStatusCard } from './RankStatusCard.js';

import type { GradingRequirements } from '@repo/contracts/grading-requirements';
import type { BeltRank } from '@repo/contracts/ranks';

import i18n from '@/i18n';

function rank(overrides: Partial<BeltRank>): BeltRank {
  return {
    id: 'rank-1',
    organisationId: null,
    systemId: 'system-1',
    level: 1,
    sortOrder: 10,
    nameJa: null,
    nameRomaji: 'Jukyu',
    nameEn: '10th Kyu',
    nameSv: '10 Kyu',
    nameFi: '10. Kyu',
    beltColor: '#FFFFFF',
    visuals: { gradient: 'white' } as BeltRank['visuals'],
    imageUrl: null,
    descriptionEn: null,
    descriptionSv: null,
    descriptionFi: null,
    publiclyVisible: false,
    slug: null,
    minAge: null,
    nextRankId: null,
    defaultProtocolForm: null,
    twoStepAllowed: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

const CURRENT = rank({ id: 'rank-1', imageUrl: 'https://example.test/files/belt.png' });
const NEXT = rank({ id: 'rank-2', level: 2, nameEn: '9th Kyu', nameSv: '9 Kyu' });

const s = vi.hoisted(() => ({
  nextRank: {} as Record<string, unknown>,
  requirements: undefined as unknown,
  flags: {} as Record<string, boolean>,
  goal: null as { sessionsPerWeek: number | null } | null,
  nextEvent: null as { date: string } | null,
}));

vi.mock('../lib/useNextRank.js', () => ({ useNextRank: () => s.nextRank }));
vi.mock('@/entities/me', () => ({ useSession: () => ({ data: { user: { id: 'u1' } } }) }));
vi.mock('@/entities/rank-requirement', () => ({
  useRequirementsQuery: () => ({ data: s.requirements }),
}));
vi.mock('@/entities/progress', () => ({
  useProgressListQuery: (type: string) => ({
    data:
      type === 'technique'
        ? [
            {
              id: 'p1',
              userId: 'u1',
              contentType: 'technique',
              techniqueId: 't-1',
              patternId: null,
              status: 'grading_ready',
              studentNotes: '',
              instructorNotes: '',
              lastPracticedAt: null,
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ]
        : [],
  }),
}));
vi.mock('@/entities/training-log', () => ({
  countSessionsThisWeek: () => 2,
  weekStart: () => '2026-12-14',
  useTrainingGoalQuery: () => ({ data: s.goal }),
  useTrainingSessionsQuery: () => ({ data: [] }),
}));
vi.mock('@/entities/grading-event', () => ({
  useNextGradingEventQuery: () => ({ data: { event: s.nextEvent } }),
}));
vi.mock('@/shared/lib/feature-flags', () => ({
  useFeatureFlag: (code: string) => s.flags[code] ?? false,
}));
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));

const REQS = {
  rankId: 'rank-2',
  setId: null,
  hokeiGroups: [],
  kobo: [],
  koboTested: [],
  otherPatterns: [],
  otherPatternsTested: [],
  kihon: ['t-1', 't-2', 't-3', 't-4'],
  kihonTested: [],
  jissenMinutes: null,
  jissenTested: false,
  minMonthsSincePreviousRank: null,
  requiresTheoricExam: false,
  requiresEssay: false,
  ageGroup: null,
  ageGroups: [],
  ageBasis: 'age_on_grading_date',
  ageUnknown: false,
} as GradingRequirements;

function renderCard() {
  return render(
    <I18nextProvider i18n={i18n}>
      <RankStatusCard />
    </I18nextProvider>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
  s.nextRank = {
    currentRank: CURRENT,
    currentRankDate: '2026-05-10',
    currentRankVerified: true,
    currentShogo: null,
    nextRank: NEXT,
    isPending: false,
    isError: false,
  };
  s.requirements = REQS;
  s.flags = {};
  s.goal = null;
  s.nextEvent = null;
});

describe('<RankStatusCard>', () => {
  it('shows the current rank with its own picture from the belt catalog', () => {
    renderCard();
    expect(screen.getByTestId('current-rank-name')).toHaveTextContent('10th Kyu');
    expect(screen.getByTestId('current-rank-image')).toHaveAttribute(
      'src',
      'https://example.test/files/belt.png',
    );
  });

  it('draws the belt when the rank has no picture', () => {
    s.nextRank = { ...s.nextRank, currentRank: rank({ imageUrl: null }) };
    renderCard();
    expect(screen.queryByTestId('current-rank-image')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: /10th Kyu/ })).toBeInTheDocument();
  });

  it('shows a shogo title and its belt in place of the rank picture', () => {
    s.nextRank = {
      ...s.nextRank,
      currentShogo: {
        code: 'renshi',
        nameEn: 'Renshi',
        nameSv: 'Renshi',
        nameFi: 'Renshi',
        nameJa: '錬士',
        minRankId: null,
        sortOrder: 1,
        visuals: { gradient: 'black', overlayTopHalf: 'magenta' },
        imageUrl: null,
      },
    };
    renderCard();
    expect(screen.getByTestId('current-shogo')).toHaveTextContent('Renshi');
    expect(screen.getByRole('img', { name: 'The belt for Renshi' })).toBeInTheDocument();
    expect(screen.queryByTestId('current-rank-image')).not.toBeInTheDocument();
  });

  it("shows a shogo title's uploaded belt picture when it has one", () => {
    s.nextRank = {
      ...s.nextRank,
      currentShogo: {
        code: 'kyoshi',
        nameEn: 'Kyoshi',
        nameSv: 'Kyoshi',
        nameFi: 'Kyoshi',
        nameJa: '教士',
        minRankId: null,
        sortOrder: 2,
        visuals: { gradient: 'black', overlayTopHalf: 'green' },
        imageUrl: 'https://example.test/files/kyoshi.png',
      },
    };
    renderCard();
    expect(screen.getByTestId('current-shogo-image')).toHaveAttribute(
      'src',
      'https://example.test/files/kyoshi.png',
    );
    expect(screen.queryByTestId('current-shogo-belt')).not.toBeInTheDocument();
    expect(screen.queryByTestId('current-rank-image')).not.toBeInTheDocument();
  });

  it('marks a verified rank and leaves a self-reported one unmarked', () => {
    const { unmount } = renderCard();
    expect(screen.getByLabelText('Verified by the club')).toBeInTheDocument();
    unmount();
    s.nextRank = { ...s.nextRank, currentRankVerified: false };
    renderCard();
    expect(screen.queryByLabelText('Verified by the club')).not.toBeInTheDocument();
    expect(screen.getByText(/self-reported/)).toBeInTheDocument();
  });

  it('shows the progress towards the next rank', () => {
    renderCard();
    expect(screen.getByTestId('rank-progress-pct')).toHaveTextContent('25%');
    expect(screen.getByText(/1 of 4 requirements met/)).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
  });

  it('asks a user without a rank to add their gradings', () => {
    s.nextRank = { ...s.nextRank, currentRank: null, currentRankDate: null };
    renderCard();
    expect(screen.getByRole('link', { name: 'Add your gradings' })).toHaveAttribute(
      'href',
      '/grading-history',
    );
  });

  it('shows the week and the next grading only with their features on', () => {
    s.goal = { sessionsPerWeek: 3 };
    s.nextEvent = { date: '2027-01-20' };
    const { unmount } = renderCard();
    expect(screen.queryByTestId('status-week')).not.toBeInTheDocument();
    expect(screen.queryByTestId('status-next-grading')).not.toBeInTheDocument();
    unmount();
    s.flags = { 'training-log': true, 'grading-events': true };
    renderCard();
    expect(screen.getByTestId('status-week')).toBeInTheDocument();
    expect(screen.getByTestId('status-next-grading')).toBeInTheDocument();
  });
});
