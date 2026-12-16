import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { type BeltRank } from '@/entities/belt-rank';
import { useDeleteShogoTitle, type ShogoTitle } from '@/entities/shogo-title';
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

export interface ShogoTitlesTableProps {
  shogos: ShogoTitle[];
  ranks: BeltRank[];
  onEdit: (shogo: ShogoTitle) => void;
}

export function ShogoTitlesTable({
  shogos,
  ranks,
  onEdit,
}: ShogoTitlesTableProps): React.ReactElement {
  const { t } = useTranslation();
  const del = useDeleteShogoTitle();
  const [pendingDelete, setPendingDelete] = React.useState<ShogoTitle | null>(null);

  const ranksById = React.useMemo(() => {
    const map = new Map<string, BeltRank>();
    for (const r of ranks) map.set(r.id, r);
    return map;
  }, [ranks]);

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-on-surface-variant">
            <tr>
              <th className="py-2">{t('admin.beltCatalog.preview')}</th>
              <th className="py-2">{t('admin.beltCatalog.fields.code')}</th>
              <th className="py-2">{t('admin.beltCatalog.fields.nameEn')}</th>
              <th className="py-2">{t('admin.beltCatalog.fields.nameJa')}</th>
              <th className="py-2">{t('admin.beltCatalog.fields.minRank')}</th>
              <th className="py-2">{t('admin.beltCatalog.fields.sortOrder')}</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {shogos.map((s) => (
              <tr key={s.code}>
                <td className="w-32 py-2">
                  {s.imageUrl ? (
                    <img
                      src={s.imageUrl}
                      alt={t('admin.beltCatalog.image.alt', { name: s.nameEn })}
                      className="h-10 w-24 object-contain"
                      loading="lazy"
                    />
                  ) : (
                    <BeltGraphic {...s.visuals} className="w-24" />
                  )}
                </td>
                <td className="py-2 font-mono">{s.code}</td>
                <td className="py-2">{s.nameEn}</td>
                <td className="py-2">{s.nameJa}</td>
                <td className="py-2">{ranksById.get(s.minRankId ?? '')?.nameRomaji ?? '—'}</td>
                <td className="py-2">{s.sortOrder}</td>
                <td className="py-2 text-right">
                  <Button variant="outline" size="sm" onClick={() => onEdit(s)}>
                    {t('admin.beltCatalog.actions.edit')}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="ml-2"
                    onClick={() => setPendingDelete(s)}
                  >
                    {t('admin.beltCatalog.actions.delete')}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={pendingDelete !== null} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('admin.beltCatalog.confirmDelete.title')}</DialogTitle>
            <DialogDescription>
              {t('admin.beltCatalog.confirmDelete.shogoBody', {
                code: pendingDelete?.code ?? '',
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
                  del.mutate(pendingDelete.code, { onSuccess: () => setPendingDelete(null) });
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
