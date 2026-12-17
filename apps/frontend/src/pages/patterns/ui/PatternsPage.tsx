import { useNavigate, useSearch } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import type { Pattern } from '@repo/contracts/patterns';

import {
  PATTERN_FILTER_PARAMS,
  PatternCard,
  PatternRow,
  usePatternsQuery,
} from '@/entities/pattern';
import { useProgressListQuery } from '@/entities/progress';
import {
  STATUS_GROUP,
  useCatalogueUrlState,
  type CatalogueSearch,
  type FilterGroupDef,
  type StatusOf,
} from '@/features/catalogue-filters';
import { ProgressEditorDialog } from '@/features/progress-editor-dialog';
import { ProgressMenu, ProgressNotesButton } from '@/features/progress-menu';
import { CatalogueBrowser } from '@/widgets/catalogue-browser';

/**
 * The pattern catalogue (hokei and sequences) for a student. The whole
 * catalogue is loaded once and filtered here, also by the user's own
 * progress. Each pattern shows the user's progress as a menu that saves a
 * new level at once, and a notes button that opens the progress dialog.
 * Search text, filters and the list/cards view live in the URL; the view
 * last chosen is also remembered on the device.
 */
export function PatternsPage(): React.ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const search = useSearch({ from: '/_app/patterns' }) as CatalogueSearch;
  const { filter, setFilter, view, setView } = useCatalogueUrlState({
    search,
    setSearch: (update) =>
      void navigate({
        to: '/patterns',
        search: (prev) => update(prev as CatalogueSearch),
        replace: true,
      }),
    params: PATTERN_FILTER_PARAMS,
    viewKey: 'patterns',
  });

  const { data: patterns = [], isPending } = usePatternsQuery();
  const { data: allProgress = [] } = useProgressListQuery();
  const progressById = React.useMemo(
    () =>
      new Map(allProgress.filter((p) => p.patternId).map((p) => [p.patternId as string, p])),
    [allProgress],
  );
  const statusOf = React.useCallback<StatusOf<Pattern>>(
    (pattern) => progressById.get(pattern.id)?.status ?? 'not_started',
    [progressById],
  );

  const [editing, setEditing] = React.useState<{ id: string; label: string } | null>(null);

  const groups: FilterGroupDef[] = [
    { id: STATUS_GROUP, label: t('catalogue.filters.status') },
    { id: 'pattern_type', label: t('patterns.filters.patternType') },
    { id: 'hokei_subtype', label: t('patterns.filters.hokeiSubtype') },
  ];

  const actions = (row: Pattern): React.ReactNode => (
    <>
      <ProgressMenu
        contentType="pattern"
        contentId={row.id}
        contentName={row.nameRomaji}
        progress={progressById.get(row.id)}
      />
      <ProgressNotesButton
        contentName={row.nameRomaji}
        onClick={() => setEditing({ id: row.id, label: row.nameRomaji })}
      />
    </>
  );

  return (
    <main className="container py-8">
      <h1 className="text-2xl font-semibold tracking-tight">{t('patterns.title')}</h1>
      <p className="mt-2 max-w-2xl text-on-surface-variant">{t('patterns.description')}</p>

      <section className="mt-6">
        <CatalogueBrowser
          items={patterns}
          isPending={isPending}
          filter={filter}
          onFilterChange={setFilter}
          view={view}
          onViewChange={setView}
          groups={groups}
          statusOf={statusOf}
          texts={{
            searchLabel: t('patterns.search.label'),
            searchPlaceholder: t('patterns.search.placeholder'),
            empty: t('patterns.empty'),
            result: (count, total) => t('patterns.filters.result', { count, total }),
            unit: (count) => t('patterns.filters.countUnit', { count }),
          }}
          renderCard={(row) => <PatternCard pattern={row} actions={actions(row)} />}
          renderRow={(row) => <PatternRow pattern={row} actions={actions(row)} />}
        />
      </section>

      {editing ? (
        <ProgressEditorDialog
          open
          onOpenChange={(o) => {
            if (!o) setEditing(null);
          }}
          contentType="pattern"
          contentId={editing.id}
          contentLabel={editing.label}
        />
      ) : null}
    </main>
  );
}
