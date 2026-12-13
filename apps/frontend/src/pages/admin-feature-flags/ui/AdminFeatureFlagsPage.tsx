import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  useAdminFeatureFlagsQuery,
  useUpdateFeatureFlagMutation,
} from '@/entities/feature-flag';
import { formatDate } from '@/i18n/formatters';
import { Button, DataList } from '@/shared/ui';

/**
 * Sysadmin-only admin page for toggling feature flags. Each row in
 * `useAdminFeatureFlagsQuery` becomes a table row with a toggle button that
 * patches the flag via `useUpdateFeatureFlagMutation`. The "last updated"
 * cell shows the user id plus a locale-formatted timestamp so date-fns is
 * not required.
 *
 * i18n keys live under `admin.featureFlags.*`. They are seeded in Task 11;
 * before then the keys render as their raw paths, which is acceptable for
 * a sysadmin-only surface.
 *
 * The "last updated" cell shows the updater's name (or email if the name
 * is null — some users signed up without a name) plus a locale-formatted
 * timestamp. Raw UUIDs never surface.
 */
export function AdminFeatureFlagsPage(): React.ReactElement {
  const { t } = useTranslation();
  const { data: rows = [], isLoading } = useAdminFeatureFlagsQuery();
  const updateMut = useUpdateFeatureFlagMutation();

  if (isLoading) {
    return <p className="container py-8">{t('common.loading')}</p>;
  }

  return (
    <main className="container py-8">
      <h1 className="text-2xl font-semibold tracking-tight" data-tour="page-feature-flags">
        {t('admin.featureFlags.title')}
      </h1>
      <DataList
        className="mt-6"
        rows={rows}
        rowKey={(row) => row.code}
        columns={[
          {
            id: 'code',
            header: t('admin.featureFlags.code'),
            cell: (row) => row.code,
            card: 'title',
            className: 'font-mono',
          },
          {
            id: 'enabled',
            header: t('admin.featureFlags.enabled'),
            cell: (row) => (
              <Button
                size="sm"
                variant={row.enabled ? 'default' : 'outline'}
                onClick={() =>
                  updateMut.mutate({
                    code: row.code,
                    input: { enabled: !row.enabled },
                  })
                }
                disabled={updateMut.isPending}
                aria-pressed={row.enabled}
              >
                {row.enabled ? t('admin.featureFlags.on') : t('admin.featureFlags.off')}
              </Button>
            ),
          },
          {
            id: 'lastUpdated',
            header: t('admin.featureFlags.lastUpdated'),
            cell: (row) =>
              row.updatedBy
                ? `${row.updatedBy.name ?? row.updatedBy.email} · ${formatDate(row.updatedAt, { dateStyle: 'medium', timeStyle: 'short' })}`
                : '—',
            className: 'text-on-surface-variant',
          },
        ]}
      />
    </main>
  );
}
