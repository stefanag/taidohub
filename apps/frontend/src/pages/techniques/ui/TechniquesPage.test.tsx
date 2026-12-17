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
  useClassificationCategoriesByRootQuery: () => ({ data: [], isPending: false }),
}));
vi.mock('@/entities/progress', async (orig) => ({
  ...(await orig<object>()),
  useProgressListQuery: () => ({
    data: [
      {
        id: 'p1',
        techniqueId: 't2',
        patternId: null,
        status: 'learning',
        studentNotes: 'Keep the hip low',
        lastPracticedAt: '2026-12-01',
      },
    ],
  }),
  useUpsertTechniqueProgressMutation: () => ({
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

const tech = (id: string, nameRomaji: string): Technique =>
  ({
    id,
    nameRomaji,
    nameJa: '',
    nameEn: '',
    nameSv: '',
    nameFi: '',
    isKihon: false,
    classificationsByRoot: { technique_type: [], sotai_category: [], attack_type: [] },
    classifications: [],
  }) as unknown as Technique;

vi.mock('@/entities/technique', async (orig) => ({
  ...(await orig<object>()),
  useTechniquesQuery: () => ({
    data: [tech('t1', 'sen geri'), tech('t2', 'un geri')],
    isPending: false,
  }),
}));

import { TechniquesPage } from './TechniquesPage.js';

import type { Technique } from '@repo/contracts/techniques';

function renderPage(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <TechniquesPage />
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

describe('<TechniquesPage>', () => {
  it('shows techniques as cards by default and as rows when the URL says list', () => {
    renderPage();
    expect(screen.getAllByTestId('technique-card')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Cards' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows rows for view=list', () => {
    h.search = { view: 'list' };
    renderPage();
    expect(screen.getAllByTestId('technique-row')).toHaveLength(2);
  });

  it('filters by the user’s progress from the URL', () => {
    h.search = { status: 'learning' };
    renderPage();
    const cards = screen.getAllByTestId('technique-card');
    expect(cards).toHaveLength(1);
    expect(within(cards[0]!).getByText('un geri')).toBeInTheDocument();
  });

  it('saves a new progress level from the menu, keeping the notes and date', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Progress on un geri: Learning. Change' }));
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
      screen.getByRole('button', { name: 'Progress on sen geri: Not started. Change' }),
    );
    await user.click(await screen.findByRole('menuitemradio', { name: 'Learning' }));
    expect(h.upsert).toHaveBeenCalledWith({
      id: 't1',
      input: { status: 'learning', studentNotes: '', lastPracticedAt: null },
    });
  });

  it('opens the progress dialog from the notes button', async () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Notes on un geri' }));
    await waitFor(() => expect(h.dialog).toHaveBeenCalledWith('un geri'));
  });

  it('puts a search into the URL and remembers the chosen view', () => {
    renderPage();
    fireEvent.change(screen.getByLabelText('Search technique'), { target: { value: 'un' } });
    const call = h.navigate.mock.calls.at(-1)![0] as {
      search: (prev: object) => object;
    };
    expect(call.search({ view: 'list' })).toEqual({ q: 'un', view: 'list' });

    fireEvent.click(screen.getByRole('button', { name: 'List' }));
    expect(localStorage.getItem('taidohub.view.techniques')).toBe('list');
  });
});
