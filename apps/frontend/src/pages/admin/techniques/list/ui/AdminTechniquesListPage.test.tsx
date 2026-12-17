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
  useClassificationCategoriesByRootQuery: () => ({ data: [], isPending: false }),
}));
vi.mock('@/entities/technique', async (orig) => ({
  ...(await orig<object>()),
  useTechniquesQuery: () => ({
    data: [
      {
        id: 't1',
        nameRomaji: 'sen geri',
        nameJa: '',
        nameEn: '',
        nameSv: '',
        nameFi: '',
        isKihon: false,
        classificationsByRoot: { technique_type: [], sotai_category: [], attack_type: [] },
        classifications: [],
      } as unknown as Technique,
    ],
    isPending: false,
  }),
  useDeleteTechniqueMutation: () => ({ mutate: h.remove, isPending: false }),
}));

import { AdminTechniquesListPage } from './AdminTechniquesListPage.js';

import type { Technique } from '@repo/contracts/techniques';

beforeEach(() => {
  h.search = {};
  h.navigate.mockReset();
  h.remove.mockReset();
  localStorage.clear();
});
afterEach(() => vi.restoreAllMocks());

describe('<AdminTechniquesListPage>', () => {
  it('shows, edits and deletes a technique from its icon buttons', () => {
    render(<AdminTechniquesListPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Show sen geri' }));
    expect(h.navigate).toHaveBeenLastCalledWith({
      to: '/admin/techniques/$techniqueId',
      params: { techniqueId: 't1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Edit sen geri' }));
    expect(h.navigate).toHaveBeenLastCalledWith({
      to: '/admin/techniques/$techniqueId/edit',
      params: { techniqueId: 't1' },
    });

    vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    fireEvent.click(screen.getByRole('button', { name: 'Delete sen geri' }));
    expect(h.remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete sen geri' }));
    expect(h.remove).toHaveBeenCalledWith('t1');
  });

  it('uses the view remembered on the device when the URL has none', () => {
    localStorage.setItem('taidohub.view.admin-techniques', 'list');
    render(<AdminTechniquesListPage />);
    expect(screen.getAllByTestId('technique-row')).toHaveLength(1);
  });
});
