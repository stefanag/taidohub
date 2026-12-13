import * as React from 'react';

import { useIsMobile } from '@/shared/lib/hooks';
import { cn } from '@/shared/lib/utils';

/** One column of a DataList: a table column from md, a line of a card below it. */
export interface DataListColumn<T> {
  id: string;
  header: React.ReactNode;
  cell: (row: T) => React.ReactNode;
  /**
   * Its place in the card on a phone: `title` heads the card (one column),
   * `detail` is a line with the header as its label (the default), `hidden`
   * only shows in the table.
   */
  card?: 'title' | 'detail' | 'hidden';
  /** The table header is for screen readers only (a column of buttons, say). */
  srOnlyHeader?: boolean;
  /** Classes for the table cell and its header. */
  className?: string;
}

export interface DataListProps<T> {
  rows: readonly T[];
  columns: readonly DataListColumn<T>[];
  rowKey: (row: T) => string;
  /** Opens a row: the whole table row, and the card's title, which becomes a button. */
  onSelect?: (row: T) => void;
  /** Buttons for a row: the table's last cell, the card's top right corner. */
  actions?: (row: T) => React.ReactNode;
  /** Where the card puts its buttons: its top right corner, or a row at its foot (several buttons). */
  cardActionsAt?: 'top' | 'bottom';
  /** Buttons for the card only, when the table has them in a column of its own. */
  cardActions?: (row: T) => React.ReactNode;
  /** The screen-reader header of the actions column. */
  actionsLabel?: string;
  /** Shown under a row, full width, when it returns something (an expanded row). */
  detail?: (row: T) => React.ReactNode;
  className?: string;
  'data-testid'?: string;
  /** A `data-testid` on each row (table row or card). */
  rowTestId?: string;
}

/**
 * A list of records: a table from `md` (768 px), a card per row below it,
 * from one set of columns. Only the view that fits is rendered. See
 * docs/superpowers/plans/2026-12-13-mobile-layout.md, stage 2.
 */
export function DataList<T>(props: DataListProps<T>): React.ReactElement {
  return useIsMobile() ? <DataListCards {...props} /> : <DataListTable {...props} />;
}

function DataListTable<T>({
  rows,
  columns,
  rowKey,
  onSelect,
  actions,
  actionsLabel,
  detail,
  className,
  'data-testid': testId,
  rowTestId,
}: DataListProps<T>): React.ReactElement {
  const span = columns.length + (actions ? 1 : 0);
  return (
    <table className={cn('w-full text-sm', className)} data-testid={testId}>
      <thead className="border-b text-left text-xs uppercase text-on-surface-variant">
        <tr>
          {columns.map((c) => (
            <th key={c.id} className={cn('px-2 py-2', c.srOnlyHeader && 'sr-only', c.className)}>
              {c.header}
            </th>
          ))}
          {actions ? <th className="sr-only px-2 py-2">{actionsLabel}</th> : null}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const more = detail?.(row);
          return (
            <React.Fragment key={rowKey(row)}>
              <tr
                data-testid={rowTestId}
                onClick={onSelect ? () => onSelect(row) : undefined}
                className={cn(
                  'border-b',
                  onSelect && 'cursor-pointer hover:bg-surface-container-low/50',
                )}
              >
                {columns.map((c) => (
                  <td key={c.id} className={cn('px-2 py-2', c.className)}>
                    {c.cell(row)}
                  </td>
                ))}
                {actions ? (
                  <td className="px-2 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                    {actions(row)}
                  </td>
                ) : null}
              </tr>
              {more ? (
                <tr className="bg-surface-container-low/30">
                  <td colSpan={span} className="px-2 py-3">
                    {more}
                  </td>
                </tr>
              ) : null}
            </React.Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

function DataListCards<T>({
  rows,
  columns,
  rowKey,
  onSelect,
  actions,
  cardActions,
  cardActionsAt = 'top',
  detail,
  className,
  'data-testid': testId,
  rowTestId,
}: DataListProps<T>): React.ReactElement {
  const buttons = cardActions ?? actions;
  const top = cardActionsAt === 'top';
  const title = columns.find((c) => c.card === 'title');
  const lines = columns.filter((c) => (c.card ?? 'detail') === 'detail');
  return (
    <ul className={cn('space-y-2', className)} data-testid={testId}>
      {rows.map((row) => {
        const more = detail?.(row);
        return (
          <li
            key={rowKey(row)}
            data-testid={rowTestId}
            className="rounded-lg bg-surface-container-low p-3 text-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1 font-medium break-words">
                {title ? (
                  onSelect ? (
                    <button
                      type="button"
                      onClick={() => onSelect(row)}
                      className="min-h-11 w-full text-left underline-offset-4 hover:underline"
                    >
                      {title.cell(row)}
                    </button>
                  ) : (
                    title.cell(row)
                  )
                ) : null}
              </div>
              {buttons && top ? <div className="flex shrink-0 gap-1">{buttons(row)}</div> : null}
            </div>
            {lines.length > 0 ? (
              <dl className="mt-2 grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-3 gap-y-1">
                {lines.map((c) => (
                  <React.Fragment key={c.id}>
                    <dt className="text-on-surface-variant">{c.header}</dt>
                    <dd className="min-w-0 break-words">{c.cell(row)}</dd>
                  </React.Fragment>
                ))}
              </dl>
            ) : null}
            {more ? <div className="mt-3">{more}</div> : null}
            {buttons && !top ? (
              <div className="mt-3 flex flex-wrap gap-2">{buttons(row)}</div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
