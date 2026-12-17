import { SlidersHorizontal } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import type { ListView } from '@/shared/lib/catalogue';

import {
  ActiveCatalogueFilters,
  CatalogueFilters,
  CatalogueSearchField,
  chosenCount,
  filterItems,
  type CatalogueCountTexts,
  type CatalogueFilter,
  type CatalogueItem,
  type FilterGroupDef,
  type StatusOf,
} from '@/features/catalogue-filters';
import { Button, Sheet, SheetContent, SheetHeader, SheetTitle, ViewToggle } from '@/shared/ui';

/** Words that depend on what the catalogue holds (techniques, patterns). */
export interface CatalogueBrowserTexts extends CatalogueCountTexts {
  searchLabel: string;
  searchPlaceholder: string;
  /** Shown when nothing matches. */
  empty: string;
}

export interface CatalogueBrowserProps<T extends CatalogueItem> {
  /** The whole catalogue; the filter is applied here. */
  items: readonly T[];
  isPending: boolean;
  filter: CatalogueFilter;
  onFilterChange: (next: CatalogueFilter) => void;
  view: ListView;
  onViewChange: (view: ListView) => void;
  groups: readonly FilterGroupDef[];
  /** Given: entries can also be filtered by the user's progress (a `status` group). */
  statusOf?: StatusOf<T>;
  texts: CatalogueBrowserTexts;
  /** An entry as a card (an `li`), with the page's buttons. */
  renderCard: (item: T) => React.ReactNode;
  /** An entry as a row (an `li`), with the page's buttons. */
  renderRow: (item: T) => React.ReactNode;
}

/**
 * Browsing a catalogue (techniques, patterns): a search field and a
 * list/cards switch, the filter panel (in a sheet on small screens, with
 * the chosen filters as removable chips), and the matching entries as
 * cards or rows.
 */
export function CatalogueBrowser<T extends CatalogueItem>({
  items,
  isPending,
  filter,
  onFilterChange,
  view,
  onViewChange,
  groups,
  statusOf,
  texts,
  renderCard,
  renderRow,
}: CatalogueBrowserProps<T>): React.ReactElement {
  const { t } = useTranslation();
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const ids = React.useMemo(() => groups.map((g) => g.id), [groups]);
  const shown = React.useMemo(
    () => filterItems(items, filter, ids, statusOf),
    [items, filter, ids, statusOf],
  );
  const n = chosenCount(filter);
  const panelProps = {
    items,
    value: filter,
    onChange: onFilterChange,
    groups,
    texts,
    ...(statusOf ? { statusOf } : {}),
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <CatalogueSearchField
          value={filter.q}
          onChange={(q) => onFilterChange({ ...filter, q })}
          label={texts.searchLabel}
          placeholder={texts.searchPlaceholder}
          className="min-w-0 flex-1 basis-60"
        />
        <Button
          type="button"
          variant="outline"
          className="h-11 gap-2 md:hidden"
          aria-haspopup="dialog"
          onClick={() => setSheetOpen(true)}
        >
          <SlidersHorizontal className="size-4" aria-hidden />
          {t('catalogue.filters.open')}
          {n > 0 ? ` (${n})` : null}
        </Button>
        <ViewToggle value={view} onChange={onViewChange} />
      </div>

      <div className="hidden md:block">
        <CatalogueFilters {...panelProps} />
      </div>
      <div className="md:hidden">
        <ActiveCatalogueFilters {...panelProps} />
      </div>
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-2xl p-4">
          <SheetHeader className="sr-only">
            <SheetTitle>{t('catalogue.filters.title')}</SheetTitle>
          </SheetHeader>
          <CatalogueFilters {...panelProps} />
        </SheetContent>
      </Sheet>

      {isPending ? (
        <p>{t('common.loading')}</p>
      ) : shown.length === 0 ? (
        <p>{texts.empty}</p>
      ) : view === 'grid' ? (
        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((item) => (
            <React.Fragment key={item.id}>{renderCard(item)}</React.Fragment>
          ))}
        </ul>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {shown.map((item) => (
            <React.Fragment key={item.id}>{renderRow(item)}</React.Fragment>
          ))}
        </ul>
      )}
    </div>
  );
}
