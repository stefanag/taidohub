import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DataList, type DataListColumn } from './data-list.js';

const { isMobile } = vi.hoisted(() => ({ isMobile: { value: false } }));
vi.mock('@/shared/lib/hooks', () => ({ useIsMobile: () => isMobile.value }));

interface Row {
  id: string;
  name: string;
  role: string;
  note: string;
}

const rows: Row[] = [
  { id: '1', name: 'Aiko', role: 'Instructor', note: 'Visible in the table only' },
  { id: '2', name: 'Bo', role: 'Student', note: 'Also table only' },
];

const columns: DataListColumn<Row>[] = [
  { id: 'name', header: 'Name', cell: (r) => r.name, card: 'title' },
  { id: 'role', header: 'Role', cell: (r) => r.role },
  { id: 'note', header: 'Note', cell: (r) => r.note, card: 'hidden' },
];

function renderList(onSelect = vi.fn(), action = vi.fn()) {
  render(
    <DataList
      rows={rows}
      columns={columns}
      rowKey={(r) => r.id}
      rowTestId="row"
      onSelect={onSelect}
      actionsLabel="Actions"
      actions={(r) => (
        <button type="button" onClick={() => action(r.id)}>
          Remove {r.name}
        </button>
      )}
      detail={(r) => (r.id === '2' ? <p>More about Bo</p> : null)}
    />,
  );
  return { onSelect, action };
}

beforeEach(() => {
  isMobile.value = false;
});

describe('<DataList>', () => {
  it('is a table from md, with every column and the expanded row', async () => {
    const { onSelect, action } = renderList();
    const table = screen.getByRole('table');
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['Name', 'Role', 'Note', 'Actions']);
    expect(screen.getAllByTestId('row')).toHaveLength(2);
    expect(screen.getByText('Visible in the table only')).toBeInTheDocument();
    expect(screen.getByText('More about Bo')).toBeInTheDocument();

    await userEvent.click(screen.getByText('Aiko'));
    expect(onSelect).toHaveBeenCalledWith(rows[0]);
    // An action never opens the row.
    await userEvent.click(screen.getByRole('button', { name: 'Remove Bo' }));
    expect(action).toHaveBeenCalledWith('2');
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('is a card per row on a phone, titled by its title column', async () => {
    isMobile.value = true;
    const { onSelect } = renderList();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    const cards = screen.getAllByTestId('row');
    expect(cards).toHaveLength(2);

    const first = within(cards[0]!);
    expect(first.getByText('Role')).toBeInTheDocument();
    expect(first.getByText('Instructor')).toBeInTheDocument();
    expect(first.queryByText('Visible in the table only')).not.toBeInTheDocument();
    expect(first.getByRole('button', { name: 'Remove Aiko' })).toBeInTheDocument();
    expect(within(cards[1]!).getByText('More about Bo')).toBeInTheDocument();

    await userEvent.click(first.getByRole('button', { name: 'Aiko' }));
    expect(onSelect).toHaveBeenCalledWith(rows[0]);
  });

  it('puts the buttons in a row at the card’s foot when asked', () => {
    isMobile.value = true;
    render(
      <DataList
        rows={rows}
        columns={columns}
        rowKey={(r) => r.id}
        rowTestId="row"
        cardActionsAt="bottom"
        actions={(r) => <button type="button">Open {r.name}</button>}
      />,
    );
    const card = screen.getAllByTestId('row')[0]!;
    const button = within(card).getByRole('button', { name: 'Open Aiko' });
    // After the details: the card's last element holds the button row.
    expect(card.lastElementChild).toContainElement(button);
    expect(card.firstElementChild).not.toContainElement(button);
  });
});
