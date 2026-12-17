import { useNavigate, useSearch } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import type { Technique } from '@repo/contracts/techniques';

import {
  TECHNIQUE_FILTER_PARAMS,
  TechniqueCard,
  TechniqueRow,
  useDeleteTechniqueMutation,
  useTechniquesQuery,
} from '@/entities/technique';
import {
  useCatalogueUrlState,
  type CatalogueSearch,
  type FilterGroupDef,
} from '@/features/catalogue-filters';
import { CatalogueAdminActions, ResourceAdminListPage } from '@/shared/ui';
import { CatalogueBrowser } from '@/widgets/catalogue-browser';

/**
 * Admin technique catalogue. The whole catalogue is loaded once and
 * filtered here (any of the choices within a group, all groups together),
 * so each choice can show how many techniques it would give. Search text,
 * filters and the list/cards view live in the URL; the view last chosen is
 * also remembered on the device. Each technique has buttons to show, edit
 * and delete it.
 */
export function AdminTechniquesListPage(): React.ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const search = useSearch({ from: '/_app/admin/techniques/' }) as CatalogueSearch;
  const { filter, setFilter, view, setView } = useCatalogueUrlState({
    search,
    setSearch: (update) =>
      void navigate({
        to: '/admin/techniques',
        search: (prev) => update(prev as CatalogueSearch),
        replace: true,
      }),
    params: TECHNIQUE_FILTER_PARAMS,
    viewKey: 'admin-techniques',
  });

  const { data: techniques = [], isPending } = useTechniquesQuery();
  const deleteMut = useDeleteTechniqueMutation();

  const groups: FilterGroupDef[] = [
    { id: 'technique_type', label: t('techniques.filters.techniqueType') },
    { id: 'sotai_category', label: t('techniques.filters.sotaiCategory') },
    { id: 'attack_type', label: t('techniques.filters.attackType') },
  ];

  const actions = (row: Technique): React.ReactNode => (
    <CatalogueAdminActions
      labels={{
        show: t('admin.techniques.view', { name: row.nameRomaji }),
        edit: t('admin.techniques.edit', { name: row.nameRomaji }),
        delete: t('admin.techniques.delete', { name: row.nameRomaji }),
      }}
      onShow={() =>
        void navigate({ to: '/admin/techniques/$techniqueId', params: { techniqueId: row.id } })
      }
      onEdit={() =>
        void navigate({
          to: '/admin/techniques/$techniqueId/edit',
          params: { techniqueId: row.id },
        })
      }
      onDelete={() => {
        if (window.confirm(t('admin.techniques.deleteConfirm'))) deleteMut.mutate(row.id);
      }}
      deleting={deleteMut.isPending}
    />
  );

  return (
    <ResourceAdminListPage
      title={t('admin.techniques.title')}
      description={t('admin.techniques.description')}
      newAction={{
        label: t('admin.techniques.newTechnique'),
        onClick: () => void navigate({ to: '/admin/techniques/new' }),
      }}
    >
      <CatalogueBrowser
        items={techniques}
        isPending={isPending}
        filter={filter}
        onFilterChange={setFilter}
        view={view}
        onViewChange={setView}
        groups={groups}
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
    </ResourceAdminListPage>
  );
}
