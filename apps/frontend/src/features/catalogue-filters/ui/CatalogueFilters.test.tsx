import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { EMPTY_FILTER, STATUS_GROUP, type CatalogueFilter } from '../lib/filter.js';
import { category, technique } from '../lib/fixtures.test-utils.js';

import {
  ActiveCatalogueFilters,
  CatalogueFilters,
  type CatalogueFiltersProps,
  type FilterGroupDef,
} from './CatalogueFilters.js';

const options = {
  technique_type: [category('technique_type', 'taido'), category('technique_type', 'kamae')],
  sotai_category: [category('sotai_category', 'sentai'), category('sotai_category', 'hentai')],
  attack_type: [category('attack_type', 'kick')],
};
vi.mock('@/entities/classification-category', async (orig) => ({
  ...(await orig<object>()),
  useClassificationCategoriesByRootsQuery: () => options,
}));

const techniques = [
  technique('sen geri', { type: ['taido'], sotai: ['sentai'], attack: ['kick'] }),
  technique('hen tsuki', { type: ['taido'], sotai: ['hentai'] }),
  technique('kamae', { type: ['kamae'] }),
];

function Harness({
  initial = EMPTY_FILTER,
  withStatus = false,
}: {
  initial?: CatalogueFilter;
  withStatus?: boolean;
}) {
  const [value, setValue] = React.useState(initial);
  const groups: FilterGroupDef[] = [
    ...(withStatus ? [{ id: STATUS_GROUP, label: 'My progress' } as const] : []),
    { id: 'technique_type', label: 'Technique type' },
    { id: 'sotai_category', label: 'Sotai' },
    { id: 'attack_type', label: 'Attack type' },
  ];
  const props: CatalogueFiltersProps<(typeof techniques)[number]> = {
    items: techniques,
    value,
    onChange: setValue,
    groups,
    texts: {
      result: (count, total) => `${count} of ${total} techniques`,
      unit: (count) => (count === 1 ? 'technique' : 'techniques'),
    },
    ...(withStatus ? { statusOf: () => 'not_started' as const } : {}),
  };
  return (
    <>
      <CatalogueFilters {...props} />
      <ActiveCatalogueFilters {...props} />
    </>
  );
}

describe('<CatalogueFilters>', () => {
  it('explains how choices combine and names each choice with its count', () => {
    render(<Harness />);
    expect(screen.getByText(/Choices in different groups must all match/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Taido 2 techniques' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByRole('button', { name: 'Kick 1 technique' })).toBeInTheDocument();
  });

  it('describes the result in words and clears all', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Taido 2 techniques' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sentai 1 technique' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hentai 1 technique' }));
    expect(screen.getByRole('button', { name: 'Taido 2 techniques' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const [summary] = screen.getAllByRole('status');
    expect(summary).toHaveTextContent('2 of 3 techniques: Taido and (Sentai or Hentai)');

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getAllByRole('status')[0]).toHaveTextContent('3 of 3 techniques');
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('shows the progress group only when a status lookup is given', () => {
    const { unmount } = render(<Harness />);
    expect(screen.queryByRole('group', { name: 'My progress' })).not.toBeInTheDocument();
    unmount();
    render(<Harness withStatus />);
    expect(screen.getByRole('group', { name: 'My progress' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Not started 3 techniques' })).toBeInTheDocument();
  });
});

describe('<ActiveCatalogueFilters>', () => {
  it('lists chosen filters as chips that remove themselves', () => {
    render(<Harness initial={{ ...EMPTY_FILTER, chosen: { attack_type: ['kick'] } }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter Kick' }));
    expect(screen.queryByRole('button', { name: 'Remove filter Kick' })).not.toBeInTheDocument();
  });
});
