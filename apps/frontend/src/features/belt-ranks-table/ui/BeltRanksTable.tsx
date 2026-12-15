import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  useDeleteBeltRank,
  type BeltRank,
} from '@/entities/belt-rank';
import { type BeltSystem } from '@/entities/belt-system';
import { type Organisation } from '@/entities/organisation';
import { Button } from '@/shared/ui';
import { BeltGraphic } from '@/shared/ui/belt-graphic';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog.js';

/** A pre-filtered, pre-sorted block of ranks rendered as one collapsible section. */
export interface RankGroup {
  key: string;
  /** Section header text. When omitted, the section header is hidden. */
  label?: string;
  rows: BeltRank[];
}

export interface BeltRanksTableProps {
  groups: RankGroup[];
  systems: BeltSystem[];
  /** Orgs used to resolve organisation_id → display name in the table column. */
  orgs?: Organisation[];
  onEdit: (rank: BeltRank) => void;
}

export function BeltRanksTable({
  groups,
  systems,
  orgs = [],
  onEdit,
}: BeltRanksTableProps): React.ReactElement {
  const { t } = useTranslation();
  const del = useDeleteBeltRank();
  const [pendingDelete, setPendingDelete] = React.useState<BeltRank | null>(null);

  const systemsById = React.useMemo(() => {
    const map = new Map<string, BeltSystem>();
    for (const s of systems) map.set(s.id, s);
    return map;
  }, [systems]);

  const orgNameById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const o of orgs) map.set(o.id, o.nameEn);
    return map;
  }, [orgs]);

  return (
    <>
      <div className="space-y-4">
        {groups.map((group) => {
          const hasHeader = group.label !== undefined;
          const body = (
            <RanksTableBody
              rows={group.rows}
              systemsById={systemsById}
              orgNameById={orgNameById}
              onEdit={onEdit}
              onDelete={setPendingDelete}
              t={t}
            />
          );

          if (!hasHeader) {
            return <div key={group.key}>{body}</div>;
          }

          return (
            <details key={group.key} open className="rounded border border-outline-variant">
              <summary className="cursor-pointer select-none px-3 py-2 text-sm font-medium hover:bg-surface-container">
                {group.label} <span className="text-on-surface-variant">({group.rows.length})</span>
              </summary>
              <div className="px-3 pb-3">{body}</div>
            </details>
          );
        })}
      </div>

      <Dialog open={pendingDelete !== null} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('admin.beltCatalog.confirmDelete.title')}</DialogTitle>
            <DialogDescription>
              {t('admin.beltCatalog.confirmDelete.rankBody', {
                romaji: pendingDelete?.nameRomaji ?? '',
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingDelete(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              onClick={() => {
                if (pendingDelete) {
                  del.mutate(pendingDelete.id, { onSuccess: () => setPendingDelete(null) });
                }
              }}
              disabled={del.isPending}
            >
              {t('admin.beltCatalog.actions.delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

interface RanksTableBodyProps {
  rows: BeltRank[];
  systemsById: Map<string, BeltSystem>;
  orgNameById: Map<string, string>;
  onEdit: (rank: BeltRank) => void;
  onDelete: (rank: BeltRank) => void;
  t: ReturnType<typeof useTranslation>['t'];
}

function RanksTableBody({ rows, systemsById, orgNameById, onEdit, onDelete, t }: RanksTableBodyProps): React.ReactElement {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs uppercase text-on-surface-variant">
          <tr>
            <th className="py-2">{t('admin.beltCatalog.preview')}</th>
            <th className="py-2">{t('admin.beltCatalog.fields.nameRomaji')}</th>
            <th className="py-2">{t('admin.beltCatalog.fields.level')}</th>
            <th className="py-2">{t('admin.beltCatalog.fields.system')}</th>
            <th className="py-2">{t('admin.beltCatalog.fields.organisation')}</th>
            <th />
          </tr>
        </thead>
        <tbody className="divide-y divide-outline-variant">
          {rows.map((r) => {
            const sys = systemsById.get(r.systemId);
            return (
              <tr key={r.id}>
                <td className="w-32 py-2">
                  {r.imageUrl ? (
                    <img
                      src={r.imageUrl}
                      alt={t('admin.beltCatalog.image.alt', { name: r.nameRomaji })}
                      className="h-10 w-24 object-contain"
                      loading="lazy"
                    />
                  ) : (
                    <BeltGraphic {...r.visuals} className="w-24" />
                  )}
                </td>
                <td className="py-2">{r.nameRomaji}</td>
                <td className="py-2">{r.level}</td>
                <td className="py-2">{sys?.nameEn ?? '—'}</td>
                <td className="py-2">
                  {r.organisationId === null
                    ? t('admin.beltCatalog.organisationGlobal')
                    : (orgNameById.get(r.organisationId) ?? r.organisationId)}
                </td>
                <td className="py-2 text-right">
                  <Button variant="outline" size="sm" onClick={() => onEdit(r)}>
                    {t('admin.beltCatalog.actions.edit')}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="ml-2"
                    onClick={() => onDelete(r)}
                  >
                    {t('admin.beltCatalog.actions.delete')}
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
