import { useNavigate, useSearch } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import type { Pattern } from '@repo/contracts/patterns';

import {
  PATTERN_FILTER_PARAMS,
  PatternCard,
  PatternRow,
  useDeletePatternMutation,
  usePatternsQuery,
} from '@/entities/pattern';
import {
  useCatalogueUrlState,
  type CatalogueSearch,
  type FilterGroupDef,
} from '@/features/catalogue-filters';
import { CatalogueAdminActions, ResourceAdminListPage } from '@/shared/ui';
import { CatalogueBrowser } from '@/widgets/catalogue-browser';

/**
 * Admin pattern catalogue (hokei and sequences). The whole catalogue is
 * loaded once and filtered here (any of the choices within a group, all
 * groups together), so each choice can show how many patterns it would
 * give. Search text, filters and the list/cards view live in the URL; the
 * view last chosen is also remembered on the device. Each pattern has
 * buttons to show, edit and delete it.
 */
export function AdminPatternsListPage(): React.ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const search = useSearch({ from: '/_app/admin/patterns/' }) as CatalogueSearch;
  const { filter, setFilter, view, setView } = useCatalogueUrlState({
    search,
    setSearch: (update) =>
      void navigate({
        to: '/admin/patterns',
        search: (prev) => update(prev as CatalogueSearch),
        replace: true,
      }),
    params: PATTERN_FILTER_PARAMS,
    viewKey: 'admin-patterns',
  });

  const { data: patterns = [], isPending } = usePatternsQuery();
  const deleteMut = useDeletePatternMutation();

  const groups: FilterGroupDef[] = [
    { id: 'pattern_type', label: t('patterns.filters.patternType') },
    { id: 'hokei_subtype', label: t('patterns.filters.hokeiSubtype') },
  ];

  const actions = (row: Pattern): React.ReactNode => (
    <CatalogueAdminActions
      labels={{
        show: t('admin.patterns.view', { name: row.nameRomaji }),
        edit: t('admin.patterns.edit', { name: row.nameRomaji }),
        delete: t('admin.patterns.delete', { name: row.nameRomaji }),
      }}
      onShow={() =>
        void navigate({ to: '/admin/patterns/$patternId', params: { patternId: row.id } })
      }
      onEdit={() =>
        void navigate({ to: '/admin/patterns/$patternId/edit', params: { patternId: row.id } })
      }
      onDelete={() => {
        if (window.confirm(t('admin.patterns.deleteConfirm'))) deleteMut.mutate(row.id);
      }}
      deleting={deleteMut.isPending}
    />
  );

  return (
    <ResourceAdminListPage
      title={t('admin.patterns.title')}
      description={t('admin.patterns.description')}
      newAction={{
        label: t('admin.patterns.newPattern'),
        onClick: () => void navigate({ to: '/admin/patterns/new' }),
      }}
    >
      <CatalogueBrowser
        items={patterns}
        isPending={isPending}
        filter={filter}
        onFilterChange={setFilter}
        view={view}
        onViewChange={setView}
        groups={groups}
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
    </ResourceAdminListPage>
  );
}
