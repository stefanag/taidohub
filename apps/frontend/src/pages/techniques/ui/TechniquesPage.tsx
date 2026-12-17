import { useNavigate, useSearch } from '@tanstack/react-router';
import { NotebookPen } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { TechniqueProgressMenu } from './TechniqueProgressMenu.js';

import type { Technique } from '@repo/contracts/techniques';

import { useProgressListQuery } from '@/entities/progress';
import { useTechniquesQuery } from '@/entities/technique';
import { ProgressEditorDialog } from '@/features/progress-editor-dialog';
import {
  filterFromSearch,
  searchFromFilter,
  type StatusOf,
  type TechniqueFilter,
  type TechniqueFilterSearch,
} from '@/features/technique-filters';
import {
  readViewPreference,
  saveViewPreference,
  type ListView,
} from '@/shared/lib/view-preference';
import { Button } from '@/shared/ui';
import { TechniqueBrowser } from '@/widgets/technique-browser';

type Search = TechniqueFilterSearch & { view?: ListView };

const VIEW_KEY = 'techniques';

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
  const search = useSearch({ from: '/_app/techniques' }) as Search;
  const filter = React.useMemo(() => filterFromSearch(search), [search]);
  const view = search.view ?? readViewPreference(VIEW_KEY);

  const { data: techniques = [], isPending } = useTechniquesQuery();
  const { data: allProgress = [] } = useProgressListQuery();
  const progressByTechniqueId = React.useMemo(
    () =>
      new Map(
        allProgress
          .filter((p) => p.techniqueId)
          .map((p) => [p.techniqueId as string, p]),
      ),
    [allProgress],
  );
  const statusOf = React.useCallback<StatusOf>(
    (tech) => progressByTechniqueId.get(tech.id)?.status ?? 'not_started',
    [progressByTechniqueId],
  );

  const [editing, setEditing] = React.useState<{
    id: string;
    label: string;
  } | null>(null);

  const setFilter = (next: TechniqueFilter): void => {
    void navigate({
      to: '/techniques',
      search: (prev) => {
        const { view: keep } = prev as Search;
        return { ...searchFromFilter(next), ...(keep ? { view: keep } : {}) };
      },
      replace: true,
    });
  };
  const setView = (next: ListView): void => {
    saveViewPreference(VIEW_KEY, next);
    void navigate({
      to: '/techniques',
      search: (prev) => ({ ...(prev as Search), view: next }),
      replace: true,
    });
  };

  const actions = (row: Technique): React.ReactNode => (
    <>
      <TechniqueProgressMenu
        techniqueId={row.id}
        techniqueName={row.nameRomaji}
        progress={progressByTechniqueId.get(row.id)}
      />
      <Button
        variant="ghost"
        size="icon"
        className="size-11 shrink-0"
        aria-label={t('techniques.notes', { name: row.nameRomaji })}
        onClick={() => setEditing({ id: row.id, label: row.nameRomaji })}
      >
        <NotebookPen className="size-5" aria-hidden />
      </Button>
    </>
  );

  return (
    <main className="container py-8">
      <h1 className="text-2xl font-semibold tracking-tight">
        {t('techniques.title')}
      </h1>
      <p className="mt-2 max-w-2xl text-on-surface-variant">
        {t('techniques.description')}
      </p>

      <section className="mt-6">
        <TechniqueBrowser
          techniques={techniques}
          isPending={isPending}
          filter={filter}
          onFilterChange={setFilter}
          view={view}
          onViewChange={setView}
          statusOf={statusOf}
          renderActions={actions}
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
