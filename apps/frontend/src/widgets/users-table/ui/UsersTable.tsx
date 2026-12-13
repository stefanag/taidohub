import * as React from 'react';
import { useTranslation } from 'react-i18next';

import type { User } from '@/entities/user';

import { ImpersonateActionButton } from '@/features/user-impersonation';
import { Badge, DataList } from '@/shared/ui';

export interface UsersTableProps {
  users: User[];
  onEdit: (user: User) => void;
}

/**
 * Flat user list: a table from md, a card per user on a phone. A row (or the
 * card's e-mail) opens the edit form. Columns: email, name, role badge, status
 * badge, actions. The actions never open the row (DataList stops the click).
 */
export function UsersTable({ users, onEdit }: UsersTableProps): React.ReactElement {
  const { t } = useTranslation();

  if (users.length === 0) {
    return (
      <p className="text-on-surface-variant">
        {t('admin.users.empty', { defaultValue: 'No users found.' })}
      </p>
    );
  }

  return (
    <DataList
      rows={users}
      rowKey={(u) => u.id}
      onSelect={onEdit}
      actionsLabel={t('admin.users.fields.actions', { defaultValue: 'Actions' })}
      actions={(u) => <ImpersonateActionButton user={u} />}
      columns={[
        {
          id: 'email',
          header: t('admin.users.fields.email', { defaultValue: 'Email' }),
          cell: (u) => <span className="break-all">{u.email}</span>,
          card: 'title',
        },
        {
          id: 'name',
          header: t('admin.users.fields.name', { defaultValue: 'Name' }),
          cell: (u) => u.name ?? '—',
        },
        {
          id: 'role',
          header: t('admin.users.fields.role', { defaultValue: 'Role' }),
          cell: (u) => (
            <Badge variant={u.role === 'sysadmin' ? 'default' : 'secondary'}>
              {t(`admin.users.roles.${u.role}`, { defaultValue: u.role })}
            </Badge>
          ),
        },
        {
          id: 'status',
          header: t('admin.users.fields.status', { defaultValue: 'Status' }),
          cell: (u) =>
            u.deactivatedAt ? (
              <Badge variant="outline">
                {t('admin.users.status.deactivated', { defaultValue: 'Deactivated' })}
              </Badge>
            ) : (
              <span className="text-on-surface-variant">
                {t('admin.users.status.active', { defaultValue: 'Active' })}
              </span>
            ),
        },
      ]}
    />
  );
}
