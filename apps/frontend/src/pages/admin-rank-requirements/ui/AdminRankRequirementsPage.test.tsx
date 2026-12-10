import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as React from 'react';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AdminRankRequirementsPage } from './AdminRankRequirementsPage.js';

import type { RequirementSet } from '@repo/contracts';
import type { BeltRank } from '@repo/contracts/ranks';

import i18n from '@/i18n';
import { stubRadixPointerEvents } from '@/shared/test/radix';

const SET_ID = 'aaaaaaaa-0000-4000-8000-000000000001';
const RANK_ID = 'bbbbbbbb-0000-4000-8000-000000000002';

const REQUIREMENT_SET: RequirementSet = {
  id: SET_ID,
  name: 'Dan grading 2026',
  organisationId: null,
  effectiveDate: '2026-01-01',
  isActive: true,
  clonedFromId: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const BELT_RANK: BeltRank = {
  id: RANK_ID,
  organisationId: null,
  systemId: '11111111-0000-4000-8000-000000000009',
  level: 1,
  sortOrder: 0,
  nameJa: null,
  nameRomaji: '1st Kyu',
  nameEn: '1st Kyu',
  nameSv: '1:a Kyu',
  nameFi: '1. Kyu',
  beltColor: '#000000',
  visuals: { gradient: 'black' },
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
};

// Mutable search-param state the mocked router hooks read/write, so
// `useNavigate`'s `search` updater can be exercised without a real router.
let currentSearch: { setId?: string; rankId?: string } = {};
const navigateMock = vi.fn((opts: { search?: (prev: typeof currentSearch) => typeof currentSearch }) => {
  if (opts.search) currentSearch = opts.search(currentSearch);
});

vi.mock('@tanstack/react-router', async (orig) => {
  const actual = await orig<typeof import('@tanstack/react-router')>();
  return {
    ...actual,
    useNavigate: () => navigateMock,
    useSearch: () => currentSearch,
  };
});

const getRequirementSets = vi.fn();
vi.mock('@/entities/requirement-set/api/requirement-set.api.js', async (orig) => {
  const actual =
    await orig<typeof import('@/entities/requirement-set/api/requirement-set.api.js')>();
  return {
    ...actual,
    getRequirementSets: (...args: unknown[]) => getRequirementSets(...args),
  };
});

const getBeltRanks = vi.fn();
vi.mock('@/entities/belt-rank/api/belt-rank.api.js', async (orig) => {
  const actual = await orig<typeof import('@/entities/belt-rank/api/belt-rank.api.js')>();
  return {
    ...actual,
    getBeltRanks: (...args: unknown[]) => getBeltRanks(...args),
  };
});

vi.mock('@/features/rank-requirements-editor', () => ({
  RankRequirementsEditor: ({ setId, rankId }: { setId: string; rankId: string }) => (
    <div data-testid="rank-requirements-editor">
      editor:{setId}:{rankId}
    </div>
  ),
}));

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <AdminRankRequirementsPage />
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe('<AdminRankRequirementsPage>', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
    vi.clearAllMocks();
    currentSearch = {};
    getRequirementSets.mockResolvedValue([REQUIREMENT_SET]);
    getBeltRanks.mockResolvedValue([BELT_RANK]);
  });

  it('renders both the requirement-set and rank selectors', async () => {
    renderPage();

    expect(await screen.findByLabelText(/select a requirement set/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/select a rank/i)).toBeInTheDocument();
  });

  it('does not render the editor before both a set and a rank are selected', async () => {
    renderPage();

    await screen.findByLabelText(/select a requirement set/i);
    expect(screen.queryByTestId('rank-requirements-editor')).not.toBeInTheDocument();
  });

  it('renders the editor once both setId and rankId are present in the URL search', async () => {
    currentSearch = { setId: SET_ID, rankId: RANK_ID };
    renderPage();

    const editor = await screen.findByTestId('rank-requirements-editor');
    expect(editor).toHaveTextContent(`editor:${SET_ID}:${RANK_ID}`);
  });

  it('does not render the editor when only the set is selected', async () => {
    currentSearch = { setId: SET_ID };
    renderPage();

    await screen.findByLabelText(/select a requirement set/i);
    expect(screen.queryByTestId('rank-requirements-editor')).not.toBeInTheDocument();
  });

  it('keeps the rank selector disabled until a requirement set is chosen', async () => {
    renderPage();

    await screen.findByLabelText(/select a requirement set/i);
    expect(screen.getByLabelText(/select a rank/i)).toBeDisabled();
  });

  it("lists only the ranks of the selected set's ladder, so no rank appears twice", async () => {
    const SWETA = 'cccccccc-0000-4000-8000-000000000003';
    const dan = (id: string, organisationId: string | null): BeltRank => ({
      ...BELT_RANK,
      id,
      organisationId,
      nameRomaji: 'Shodan',
      nameEn: '1st Dan',
      nameSv: '1:a Dan',
      nameFi: '1. Dan',
    });
    getRequirementSets.mockResolvedValue([{ ...REQUIREMENT_SET, organisationId: SWETA }]);
    getBeltRanks.mockResolvedValue([
      dan('dddddddd-0000-4000-8000-000000000001', null),
      dan('dddddddd-0000-4000-8000-000000000002', SWETA),
    ]);
    currentSearch = { setId: SET_ID };
    stubRadixPointerEvents();
    const user = userEvent.setup();
    renderPage();

    const trigger = await screen.findByLabelText(/select a rank/i);
    await vi.waitFor(() => expect(trigger).toBeEnabled());
    await user.click(trigger);

    const listbox = await screen.findByRole('listbox');
    expect(within(listbox).getAllByRole('option')).toHaveLength(1);
    expect(within(listbox).getByRole('option', { name: '1st Dan' })).toBeInTheDocument();
  });
});
