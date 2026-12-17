import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  search: {} as Record<string, string>,
  navigate: vi.fn(),
  upsert: vi.fn(),
  dialog: vi.fn(),
}));

vi.mock('@tanstack/react-router', async (orig) => ({
  ...(await orig<object>()),
  useSearch: () => h.search,
  useNavigate: () => h.navigate,
}));
vi.mock('@/entities/classification-category', async (orig) => ({
  ...(await orig<object>()),
  useClassificationCategoriesByRootsQuery: () => ({}),
}));
vi.mock('@/entities/progress', async (orig) => ({
  ...(await orig<object>()),
  useProgressListQuery: () => ({
    data: [
      {
        id: 'p1',
        techniqueId: null,
        patternId: 't2',
        status: 'learning',
        studentNotes: 'Keep the hip low',
        lastPracticedAt: '2026-12-01',
      },
    ],
  }),
  useUpsertPatternProgressMutation: () => ({
    mutate: h.upsert,
    isPending: false,
    isError: false,
  }),
}));
vi.mock('@/features/progress-editor-dialog', () => ({
  ProgressEditorDialog: (props: { contentLabel: string }) => {
    h.dialog(props.contentLabel);
    return null;
  },
}));

const pattern = (id: string, nameRomaji: string): Pattern =>
  ({
    id,
    nameRomaji,
    nameJa: '',
    nameEn: '',
    nameSv: '',
    nameFi: '',
    classificationsByRoot: { pattern_type: [], hokei_subtype: [] },
    classifications: [],
  }) as unknown as Pattern;

vi.mock('@/entities/pattern', async (orig) => ({
  ...(await orig<object>()),
  usePatternsQuery: () => ({
    data: [pattern('t1', 'sei no hokei'), pattern('t2', 'yo no hokei')],
    isPending: false,
  }),
}));

import { PatternsPage } from './PatternsPage.js';

import type { Pattern } from '@repo/contracts/patterns';

function renderPage(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <PatternsPage />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  h.search = {};
  h.navigate.mockReset();
  h.upsert.mockReset();
  h.dialog.mockReset();
  localStorage.clear();
});

describe('<PatternsPage>', () => {
  it('shows techniques as cards by default and as rows when the URL says list', () => {
    renderPage();
    expect(screen.getAllByTestId('pattern-card')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Cards' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows rows for view=list', () => {
    h.search = { view: 'list' };
    renderPage();
    expect(screen.getAllByTestId('pattern-row')).toHaveLength(2);
  });

  it('filters by the user’s progress from the URL', () => {
    h.search = { status: 'learning' };
    renderPage();
    const cards = screen.getAllByTestId('pattern-card');
    expect(cards).toHaveLength(1);
    expect(within(cards[0]!).getByText('yo no hokei')).toBeInTheDocument();
  });

  it('saves a new progress level from the menu, keeping the notes and date', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(
      screen.getByRole('button', { name: 'Progress on yo no hokei: Learning. Change' }),
    );
    await user.click(await screen.findByRole('menuitemradio', { name: 'Competent' }));
    expect(h.upsert).toHaveBeenCalledWith({
      id: 't2',
      input: {
        status: 'competent',
        studentNotes: 'Keep the hip low',
        lastPracticedAt: '2026-12-01',
      },
    });
  });

  it('starts a technique with no progress from empty notes', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(
      screen.getByRole('button', { name: 'Progress on sei no hokei: Not started. Change' }),
    );
    await user.click(await screen.findByRole('menuitemradio', { name: 'Learning' }));
    expect(h.upsert).toHaveBeenCalledWith({
      id: 't1',
      input: { status: 'learning', studentNotes: '', lastPracticedAt: null },
    });
  });

  it('opens the progress dialog from the notes button', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Notes on yo no hokei' }));
    await waitFor(() => expect(h.dialog).toHaveBeenCalledWith('yo no hokei'));
  });

  it('puts a search into the URL and remembers the chosen view', () => {
    renderPage();
    fireEvent.change(screen.getByLabelText('Search pattern'), { target: { value: 'yo' } });
    const call = h.navigate.mock.calls.at(-1)![0] as {
      search: (prev: object) => object;
    };
    expect(call.search({ view: 'list' })).toEqual({ q: 'yo', view: 'list' });

    fireEvent.click(screen.getByRole('button', { name: 'List' }));
    expect(localStorage.getItem('taidohub.view.patterns')).toBe('list');
  });
});
