import { render, screen, within } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MyDataPage } from './MyDataPage.js';

import i18n from '@/i18n';

const ORG = {
  id: '44444444-4444-4444-8444-444444444444',
  type: 'national_federation' as const,
  nameEn: 'Swedish Taido Federation',
  nameSv: 'Svenska Taidoförbundet',
  nameFi: 'Ruotsin Taidoliitto',
};
const RANK = {
  id: '11111111-1111-4111-8111-111111111111',
  systemId: '22222222-2222-4222-8222-222222222222',
  level: 5,
  nameRomaji: 'Gokyu',
  nameEn: '5th kyu',
  nameSv: '5:e kyu',
  nameFi: '5. kyu',
};
const result = (over: Record<string, unknown>) => ({
  enrolmentId: crypto.randomUUID(),
  event: {
    id: crypto.randomUUID(),
    date: '2027-03-14',
    title: 'Spring grading',
    location: null,
    organisation: ORG,
  },
  rank: RANK,
  enrolledAt: '2027-03-01T10:00:00.000Z',
  withdrawnAt: null,
  result: null,
  score: null,
  resultAt: null,
  examinerName: null,
  recorded: {
    firstName: null,
    lastName: null,
    name: null,
    dateOfBirth: null,
    sex: null,
    club: null,
    appliedGrade: null,
    resultGrade: null,
  },
  condition: null,
  ...over,
});

const exportData = {
  exportedAt: '2027-04-01T10:00:00.000Z',
  account: {
    id: 'u-1',
    email: 'a@example.com',
    name: 'Aiko',
    locale: 'en',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  gradingHistory: [],
  trainingSessions: [],
  gradingResults: [
    result({ result: 'pass', score: 82 }),
    result({
      result: 'conditional_pass',
      condition: {
        description: 'Redo kata 2',
        deadline: '2027-04-30',
        status: 'active',
        resolvedAt: null,
        resolutionNote: null,
      },
    }),
    result({ withdrawnAt: '2027-03-02T10:00:00.000Z' }),
  ],
  examinerAppointments: [],
};

vi.mock('@/features/export-own-data', () => ({
  useAccountExportQuery: () => ({ isPending: false, isError: false, data: exportData }),
}));
vi.mock('@tanstack/react-query', async (orig) => {
  const actual = await orig<typeof import('@tanstack/react-query')>();
  return { ...actual, useQuery: () => ({ data: [] }) };
});
vi.mock('@/entities/pattern', () => ({ usePatternsQuery: () => ({ data: [] }) }));
vi.mock('@/entities/technique', () => ({ useTechniquesQuery: () => ({ data: [] }) }));

beforeEach(async () => {
  await i18n.changeLanguage('en');
});

describe('<MyDataPage> grading results', () => {
  it('lists each enrolment with its result, score, condition or withdrawal', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <MyDataPage />
      </I18nextProvider>,
    );
    const rows = within(screen.getByTestId('my-data-grading-results')).getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('Passed · 82 p');
    expect(rows[1]).toHaveTextContent('Passed with conditions');
    expect(rows[1]).toHaveTextContent('Redo kata 2 · Active');
    expect(rows[2]).toHaveTextContent('Withdrawn');
    expect(rows[0]).toHaveTextContent('Spring grading · Swedish Taido Federation');
  });
});
