import { Eye, Pencil, Trash2 } from 'lucide-react';
import * as React from 'react';

import { Button } from './button.js';

import { cn } from '@/shared/lib/utils';

export interface CatalogueEntryProps {
  /** The romaji name, shown first. */
  romaji: string;
  /** The Japanese name, if any. */
  ja: string | null;
  /** The name in the user's language, when it differs from the romaji. */
  local: string | null;
  /** A mark beside the name, such as "Kihon". */
  badge?: React.ReactNode;
  /** Classification names, shown as chips. */
  chips: readonly { id: string; name: string }[];
  /** Buttons for the entry: in the card's foot, or at the row's end. */
  actions?: React.ReactNode;
  testId: string;
  className?: string;
}

/** A small uppercase mark beside an entry's name, such as "Kihon". */
export function CatalogueBadge({ children }: { children: React.ReactNode }): React.ReactElement {
  return (
    <span className="shrink-0 rounded-md bg-secondary px-2 py-0.5 font-label text-[11px] font-semibold tracking-[0.06em] text-on-secondary uppercase">
      {children}
    </span>
  );
}

function Chips({ chips }: { chips: CatalogueEntryProps['chips'] }): React.ReactElement {
  return (
    <>
      {chips.map((c) => (
        <span
          key={c.id}
          className="rounded-md bg-surface-container px-2 py-0.5 text-xs text-on-tertiary-container"
        >
          {c.name}
        </span>
      ))}
    </>
  );
}

/**
 * A catalogue entry (a technique, a pattern) as a card in a grid: its
 * names, a mark and its classifications, with the page's buttons in the foot.
 */
export function CatalogueCard({
  romaji,
  ja,
  local,
  badge,
  chips,
  actions,
  testId,
  className,
}: CatalogueEntryProps): React.ReactElement {
  return (
    <li
      className={cn(
        'flex flex-col gap-2.5 rounded-xl bg-surface-container-lowest p-4 pb-2 shadow-sm',
        className,
      )}
      data-testid={testId}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="m-0 text-base leading-snug font-bold">{romaji}</h3>
          {ja ? (
            <p lang="ja" className="m-0 mt-0.5 text-sm text-on-surface-variant">
              {ja}
            </p>
          ) : null}
        </div>
        {badge}
      </div>
      {local ? <p className="m-0 text-sm text-on-surface-variant">{local}</p> : null}
      <div className="flex flex-wrap gap-1.5">
        <Chips chips={chips} />
      </div>
      {actions ? (
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-surface-container-low pt-1.5">
          {actions}
        </div>
      ) : null}
    </li>
  );
}

/** A catalogue entry as a row in a list: the same content as the card, on one line where it fits. */
export function CatalogueRow({
  romaji,
  ja,
  local,
  badge,
  chips,
  actions,
  testId,
  className,
}: CatalogueEntryProps): React.ReactElement {
  return (
    <li
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-surface-container-lowest py-1.5 pr-2 pl-4 md:grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.3fr)_minmax(0,1.4fr)_auto]',
        className,
      )}
      data-testid={testId}
    >
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">
        <span className="font-bold">{romaji}</span>
        {ja ? (
          <span lang="ja" className="text-sm text-on-surface-variant">
            {ja}
          </span>
        ) : null}
      </div>
      <span className="min-w-0 text-sm text-on-surface-variant">{local}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {badge}
        <Chips chips={chips} />
      </div>
      {actions ? <div className="ml-auto flex items-center gap-1">{actions}</div> : null}
    </li>
  );
}

export interface CatalogueAdminActionsProps {
  /** Accessible names, naming the entry: "Show sen geri", "Edit …", "Delete …". */
  labels: { show: string; edit: string; delete: string };
  onShow: () => void;
  onEdit: () => void;
  onDelete: () => void;
  deleting?: boolean;
}

/** Icon buttons to show, edit and delete a catalogue entry (44 px targets). */
export function CatalogueAdminActions({
  labels,
  onShow,
  onEdit,
  onDelete,
  deleting = false,
}: CatalogueAdminActionsProps): React.ReactElement {
  return (
    <div className="ml-auto flex items-center gap-1">
      <Button
        variant="ghost"
        size="icon"
        className="size-11"
        aria-label={labels.show}
        onClick={onShow}
      >
        <Eye className="size-5" aria-hidden />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-11"
        aria-label={labels.edit}
        onClick={onEdit}
      >
        <Pencil className="size-5" aria-hidden />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-11 text-error hover:text-error"
        aria-label={labels.delete}
        disabled={deleting}
        onClick={onDelete}
      >
        <Trash2 className="size-5" aria-hidden />
      </Button>
    </div>
  );
}
