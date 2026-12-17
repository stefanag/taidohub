import { SlidersHorizontal } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import type { ListView } from '@/shared/lib/view-preference';
import type { Technique } from '@repo/contracts/techniques';

import { TechniqueCard, TechniqueRow } from '@/entities/technique';
import {
  ActiveTechniqueFilters,
  filterTechniques,
  TechniqueFilters,
  TechniqueSearchField,
  type StatusOf,
  type TechniqueFilter,
} from '@/features/technique-filters';
import { Button, Sheet, SheetContent, SheetHeader, SheetTitle, ViewToggle } from '@/shared/ui';

export interface TechniqueBrowserProps {
  /** The whole catalogue; the filter is applied here. */
  techniques: readonly Technique[];
  isPending: boolean;
  filter: TechniqueFilter;
  onFilterChange: (next: TechniqueFilter) => void;
  view: ListView;
  onViewChange: (view: ListView) => void;
  /** Given: techniques can also be filtered by the user's progress. */
  statusOf?: StatusOf;
  /** The page's buttons for a technique, shown on its card or row. */
  renderActions: (technique: Technique) => React.ReactNode;
}

function chosenCount(filter: TechniqueFilter): number {
  return (
    filter.technique_type.length +
    filter.sotai_category.length +
    filter.attack_type.length +
    filter.status.length
  );
}

/**
 * Browsing the technique catalogue: a search field and a list/cards switch,
 * the filter panel (in a sheet on small screens, with the chosen filters as
 * removable chips), and the matching techniques as cards or rows.
 */
export function TechniqueBrowser({
  techniques,
  isPending,
  filter,
  onFilterChange,
  view,
  onViewChange,
  statusOf,
  renderActions,
}: TechniqueBrowserProps): React.ReactElement {
  const { t } = useTranslation();
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const shown = React.useMemo(
    () => filterTechniques(techniques, filter, statusOf),
    [techniques, filter, statusOf],
  );
  const n = chosenCount(filter);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <TechniqueSearchField
          value={filter.q}
          onChange={(q) => onFilterChange({ ...filter, q })}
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
          {t('techniques.filters.open')}
          {n > 0 ? ` (${n})` : null}
        </Button>
        <ViewToggle value={view} onChange={onViewChange} />
      </div>

      <div className="hidden md:block">
        <TechniqueFilters
          techniques={techniques}
          value={filter}
          onChange={onFilterChange}
          {...(statusOf ? { statusOf } : {})}
        />
      </div>
      <div className="md:hidden">
        <ActiveTechniqueFilters
          techniques={techniques}
          value={filter}
          onChange={onFilterChange}
          {...(statusOf ? { statusOf } : {})}
        />
      </div>
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-2xl p-4">
          <SheetHeader className="sr-only">
            <SheetTitle>{t('techniques.filters.title')}</SheetTitle>
          </SheetHeader>
          <TechniqueFilters
            techniques={techniques}
            value={filter}
            onChange={onFilterChange}
            {...(statusOf ? { statusOf } : {})}
          />
        </SheetContent>
      </Sheet>

      {isPending ? (
        <p>{t('common.loading')}</p>
      ) : shown.length === 0 ? (
        <p>{t('techniques.empty')}</p>
      ) : view === 'grid' ? (
        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((tech) => (
            <TechniqueCard key={tech.id} technique={tech} actions={renderActions(tech)} />
          ))}
        </ul>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {shown.map((tech) => (
            <TechniqueRow key={tech.id} technique={tech} actions={renderActions(tech)} />
          ))}
        </ul>
      )}
    </div>
  );
}
