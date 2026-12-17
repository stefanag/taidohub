import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  search: {} as Record<string, string>,
  navigate: vi.fn(),
  remove: vi.fn(),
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
vi.mock('@/entities/pattern', async (orig) => ({
  ...(await orig<object>()),
  usePatternsQuery: () => ({
    data: [
      {
        id: 't1',
        nameRomaji: 'sei no hokei',
        nameJa: '',
        nameEn: '',
        nameSv: '',
        nameFi: '',
        classificationsByRoot: { pattern_type: [], hokei_subtype: [] },
        classifications: [],
      } as unknown as Pattern,
    ],
    isPending: false,
  }),
  useDeletePatternMutation: () => ({ mutate: h.remove, isPending: false }),
}));

import { AdminPatternsListPage } from './AdminPatternsListPage.js';

import type { Pattern } from '@repo/contracts/patterns';

beforeEach(() => {
  h.search = {};
  h.navigate.mockReset();
  h.remove.mockReset();
  localStorage.clear();
});
afterEach(() => vi.restoreAllMocks());

describe('<AdminPatternsListPage>', () => {
  it('shows, edits and deletes a pattern from its icon buttons', () => {
    render(<AdminPatternsListPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Show sei no hokei' }));
    expect(h.navigate).toHaveBeenLastCalledWith({
      to: '/admin/patterns/$patternId',
      params: { patternId: 't1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Edit sei no hokei' }));
    expect(h.navigate).toHaveBeenLastCalledWith({
      to: '/admin/patterns/$patternId/edit',
      params: { patternId: 't1' },
    });

    vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    fireEvent.click(screen.getByRole('button', { name: 'Delete sei no hokei' }));
    expect(h.remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete sei no hokei' }));
    expect(h.remove).toHaveBeenCalledWith('t1');
  });

  it('uses the view remembered on the device when the URL has none', () => {
    localStorage.setItem('taidohub.view.admin-patterns', 'list');
    render(<AdminPatternsListPage />);
    expect(screen.getAllByTestId('pattern-row')).toHaveLength(1);
  });
});
