import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  diffFields,
  listAuditLogQueryOptions,
  type AuditLogEntry,
  type ListAuditLogQuery,
} from '@/entities/audit-log';
import { errorMessage } from '@/shared/api';
import { DataList } from '@/shared/ui';

export interface AuditLogTableProps {
  query: ListAuditLogQuery;
}

const ACTION_KEY = {
  create: 'created',
  update: 'updated',
  delete: 'deleted',
  move: 'moved',
  deactivate: 'deactivated',
  reactivate: 'reactivated',
  password_reset_triggered: 'passwordResetTriggered',
} as const;

const ACTION_DEFAULTS: Record<(typeof ACTION_KEY)[keyof typeof ACTION_KEY], string> = {
  created: 'created',
  updated: 'updated',
  deleted: 'deleted',
  moved: 'moved',
  deactivated: 'deactivated',
  reactivated: 'reactivated',
  passwordResetTriggered: 'password reset triggered',
};

const COLUMN_DEFAULTS = {
  when: 'When',
  who: 'Who',
  entity: 'Entity',
  action: 'Action',
  diff: 'Diff',
} as const;

export function AuditLogTable({ query }: AuditLogTableProps): React.ReactElement {
  const { t, i18n } = useTranslation();
  const { data, isLoading, isError, error } = useQuery(listAuditLogQueryOptions(query));
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set());

  const toggle = (id: string): void => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (isLoading) {
    return (
      <p className="text-on-surface-variant">
        {t('common.loading', { defaultValue: 'Loading…' })}
      </p>
    );
  }
  if (isError) {
    return (
      <p className="text-error">
        {errorMessage(t, error)}
      </p>
    );
  }
  if (!data || data.data.length === 0) {
    return (
      <p className="text-on-surface-variant">
        {t('admin.auditLog.empty', { defaultValue: 'No audit entries yet.' })}
      </p>
    );
  }

  const locale = i18n.language;
  const toggleButton = (row: AuditLogEntry): React.ReactNode => (
    <button
      type="button"
      aria-label={expanded.has(row.id) ? t('common.collapse') : t('common.expand')}
      onClick={() => toggle(row.id)}
      className="inline-flex items-center justify-center px-1 pointer-coarse:size-11"
    >
      {expanded.has(row.id) ? (
        <ChevronDown className="size-4" />
      ) : (
        <ChevronRight className="size-4" />
      )}
    </button>
  );

  return (
    <DataList
      rows={data.data}
      rowKey={(row) => row.id}
      cardActions={toggleButton}
      detail={(row) => (expanded.has(row.id) ? <BeforeAfter row={row} t={t} /> : null)}
      columns={[
        {
          id: 'toggle',
          header: '',
          srOnlyHeader: true,
          cell: toggleButton,
          card: 'hidden',
          className: 'w-6 px-0',
        },
        {
          id: 'when',
          header: t('admin.auditLog.columns.when', { defaultValue: COLUMN_DEFAULTS.when }),
          cell: (row) => new Date(row.createdAt).toLocaleString(locale),
          card: 'title',
          className: 'whitespace-nowrap',
        },
        {
          id: 'who',
          header: t('admin.auditLog.columns.who', { defaultValue: COLUMN_DEFAULTS.who }),
          cell: (row) => (row.user ? (row.user.name ?? row.user.email) : '—'),
        },
        {
          id: 'entity',
          header: t('admin.auditLog.columns.entity', { defaultValue: COLUMN_DEFAULTS.entity }),
          cell: (row) => (
            <code className="text-xs break-all">
              {row.entityType}:{row.entityId}
            </code>
          ),
        },
        {
          id: 'action',
          header: t('admin.auditLog.columns.action', { defaultValue: COLUMN_DEFAULTS.action }),
          cell: (row) => {
            const actionKey = ACTION_KEY[row.action];
            return t(`admin.auditLog.actions.${actionKey}`, {
              defaultValue: ACTION_DEFAULTS[actionKey],
            });
          },
        },
        {
          id: 'diff',
          header: t('admin.auditLog.columns.diff', { defaultValue: COLUMN_DEFAULTS.diff }),
          cell: (row) => {
            const diff = diffFields(row.before, row.after);
            return `+${diff.created.length} ~${diff.changed.length} -${diff.removed.length}`;
          },
          className: 'text-xs text-on-surface-variant',
        },
      ]}
    />
  );
}

/** The row's values before and after, side by side from md. */
function BeforeAfter({
  row,
  t,
}: {
  row: AuditLogEntry;
  t: ReturnType<typeof useTranslation>['t'];
}): React.ReactElement {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="min-w-0">
        <h4 className="mb-1 text-xs font-semibold">{t('admin.auditLog.before')}</h4>
        <pre className="overflow-auto rounded bg-surface-container-lowest p-2 text-xs">
          {row.before === null ? t('admin.auditLog.nullValue') : JSON.stringify(row.before, null, 2)}
        </pre>
      </div>
      <div className="min-w-0">
        <h4 className="mb-1 text-xs font-semibold">{t('admin.auditLog.after')}</h4>
        <pre className="overflow-auto rounded bg-surface-container-lowest p-2 text-xs">
          {row.after === null ? t('admin.auditLog.nullValue') : JSON.stringify(row.after, null, 2)}
        </pre>
      </div>
    </div>
  );
}
