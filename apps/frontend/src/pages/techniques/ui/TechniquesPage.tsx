import { useNavigate, useSearch } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import type { Technique } from '@repo/contracts/techniques';

import { useProgressListQuery } from '@/entities/progress';
import {
  TECHNIQUE_FILTER_PARAMS,
  TechniqueCard,
  TechniqueRow,
  useTechniquesQuery,
} from '@/entities/technique';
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
 * The technique catalogue for a student. The whole catalogue is loaded once
 * and filtered here, also by the user's own progress. Each technique shows
 * the user's progress as a menu that saves a new level at once, and a
 * notes button that opens the progress dialog. Search text, filters and
 * the list/cards view live in the URL; the view last chosen is also
 * remembered on the device.
 */
export function TechniquesPage(): React.ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const search = useSearch({ from: '/_app/techniques' }) as CatalogueSearch;
  const { filter, setFilter, view, setView } = useCatalogueUrlState({
    search,
    setSearch: (update) =>
      void navigate({
        to: '/techniques',
        search: (prev) => update(prev as CatalogueSearch),
        replace: true,
      }),
    params: TECHNIQUE_FILTER_PARAMS,
    viewKey: 'techniques',
  });

  const { data: techniques = [], isPending } = useTechniquesQuery();
  const { data: allProgress = [] } = useProgressListQuery();
  const progressById = React.useMemo(
    () =>
      new Map(
        allProgress.filter((p) => p.techniqueId).map((p) => [p.techniqueId as string, p]),
      ),
    [allProgress],
  );
  const statusOf = React.useCallback<StatusOf<Technique>>(
    (tech) => progressById.get(tech.id)?.status ?? 'not_started',
    [progressById],
  );

  const [editing, setEditing] = React.useState<{ id: string; label: string } | null>(null);

  const groups: FilterGroupDef[] = [
    { id: STATUS_GROUP, label: t('catalogue.filters.status') },
    { id: 'technique_type', label: t('techniques.filters.techniqueType') },
    { id: 'sotai_category', label: t('techniques.filters.sotaiCategory') },
    { id: 'attack_type', label: t('techniques.filters.attackType') },
  ];

  const actions = (row: Technique): React.ReactNode => (
    <>
      <ProgressMenu
        contentType="technique"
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
      <h1 className="text-2xl font-semibold tracking-tight">{t('techniques.title')}</h1>
      <p className="mt-2 max-w-2xl text-on-surface-variant">{t('techniques.description')}</p>

      <section className="mt-6">
        <CatalogueBrowser
          items={techniques}
          isPending={isPending}
          filter={filter}
          onFilterChange={setFilter}
          view={view}
          onViewChange={setView}
          groups={groups}
          statusOf={statusOf}
          texts={{
            searchLabel: t('techniques.search.label'),
            searchPlaceholder: t('techniques.search.placeholder'),
            empty: t('techniques.empty'),
            result: (count, total) => t('techniques.filters.result', { count, total }),
            unit: (count) => t('techniques.filters.countUnit', { count }),
          }}
          renderCard={(row) => <TechniqueCard technique={row} actions={actions(row)} />}
          renderRow={(row) => <TechniqueRow technique={row} actions={actions(row)} />}
        />
      </section>

      {editing ? (
        <ProgressEditorDialog
          open
          onOpenChange={(o) => {
            if (!o) setEditing(null);
          }}
          contentType="technique"
          contentId={editing.id}
          contentLabel={editing.label}
        />
      ) : null}
    </main>
  );
}
