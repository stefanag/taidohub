import { useNavigate, useSearch } from '@tanstack/react-router';
import { Eye, Pencil, Trash2 } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import type { Technique } from '@repo/contracts/techniques';

import {
  useDeleteTechniqueMutation,
  useTechniquesQuery,
} from '@/entities/technique';
import {
  filterFromSearch,
  searchFromFilter,
  type TechniqueFilter,
  type TechniqueFilterSearch,
} from '@/features/technique-filters';
import {
  readViewPreference,
  saveViewPreference,
  type ListView,
} from '@/shared/lib/view-preference';
import { Button, ResourceAdminListPage } from '@/shared/ui';
import { TechniqueBrowser } from '@/widgets/technique-browser';

type Search = TechniqueFilterSearch & { view?: ListView };

const VIEW_KEY = 'admin-techniques';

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
  const search = useSearch({ from: '/_app/admin/techniques/' }) as Search;
  const filter = React.useMemo(() => filterFromSearch(search), [search]);
  const view = search.view ?? readViewPreference(VIEW_KEY);

  const { data: techniques = [], isPending } = useTechniquesQuery();
  const deleteMut = useDeleteTechniqueMutation();

  const setFilter = (next: TechniqueFilter): void => {
    void navigate({
      to: '/admin/techniques',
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
      to: '/admin/techniques',
      search: (prev) => ({ ...(prev as Search), view: next }),
      replace: true,
    });
  };

  const onDelete = (row: Technique): void => {
    if (window.confirm(t('admin.techniques.deleteConfirm'))) {
      deleteMut.mutate(row.id);
    }
  };

  const actions = (row: Technique): React.ReactNode => (
    <div className="ml-auto flex items-center gap-1">
      <Button
        variant="ghost"
        size="icon"
        className="size-11"
        aria-label={t('admin.techniques.view', { name: row.nameRomaji })}
        onClick={() =>
          void navigate({
            to: '/admin/techniques/$techniqueId',
            params: { techniqueId: row.id },
          })
        }
      >
        <Eye className="size-5" aria-hidden />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-11"
        aria-label={t('admin.techniques.edit', { name: row.nameRomaji })}
        onClick={() =>
          void navigate({
            to: '/admin/techniques/$techniqueId/edit',
            params: { techniqueId: row.id },
          })
        }
      >
        <Pencil className="size-5" aria-hidden />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-11 text-error hover:text-error"
        aria-label={t('admin.techniques.delete', { name: row.nameRomaji })}
        disabled={deleteMut.isPending}
        onClick={() => onDelete(row)}
      >
        <Trash2 className="size-5" aria-hidden />
      </Button>
    </div>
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
      <TechniqueBrowser
        techniques={techniques}
        isPending={isPending}
        filter={filter}
        onFilterChange={setFilter}
        view={view}
        onViewChange={setView}
        renderActions={actions}
      />
    </ResourceAdminListPage>
  );
}
