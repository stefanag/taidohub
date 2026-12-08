import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  localName,
  setGradingEventExaminers,
  useEventExaminerCandidatesQuery,
  useGradingEventMutation,
  type GradingEventExaminer,
} from '@/entities/grading-event';
import { useErrorMessage } from '@/shared/api';
import { rankLabel } from '@/shared/lib/rank-label';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui';

export interface SetGradingExaminersDialogProps {
  eventId: string;
  current: GradingEventExaminer[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * For a grading's organisers: choose its examiners among the appointed
 * examiners whose appointment covers it, and at most one head examiner.
 */
export function SetGradingExaminersDialog({
  eventId,
  current,
  open,
  onOpenChange,
}: SetGradingExaminersDialogProps): React.ReactElement {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* Mounted while open, so each opening starts from the current examiners. */}
        {open ? (
          <ExaminersForm eventId={eventId} current={current} onDone={() => onOpenChange(false)} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ExaminersForm({
  eventId,
  current,
  onDone,
}: {
  eventId: string;
  current: GradingEventExaminer[];
  onDone: () => void;
}): React.ReactElement {
  const { t, i18n } = useTranslation();
  const errorText = useErrorMessage();
  const candidates = useEventExaminerCandidatesQuery(eventId);
  const save = useGradingEventMutation(setGradingEventExaminers);
  const [chosen, setChosen] = React.useState<string[]>(() => current.map((e) => e.userId));
  const [head, setHead] = React.useState<string | null>(
    () => current.find((e) => e.isHead)?.userId ?? null,
  );

  const toggle = (userId: string, on: boolean) => {
    setChosen((ids) => (on ? [...ids, userId] : ids.filter((id) => id !== userId)));
    if (!on && head === userId) setHead(null);
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate(
      {
        eventId,
        input: { examiners: chosen.map((userId) => ({ userId, isHead: userId === head })) },
      },
      { onSuccess: onDone },
    );
  };

  const list = candidates.data ?? [];
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t('gradings.examiners.setTitle')}</DialogTitle>
        <DialogDescription>{t('gradings.examiners.setDescription')}</DialogDescription>
      </DialogHeader>
      {candidates.isPending ? (
        <p className="text-sm text-on-surface-variant">{t('common.loading')}</p>
      ) : list.length === 0 ? (
        <p className="text-sm text-on-surface-variant">{t('gradings.examiners.noCandidates')}</p>
      ) : (
        <fieldset className="space-y-2">
          <legend className="sr-only">{t('gradings.examiners.title')}</legend>
          {list.map((c) => {
            const checked = chosen.includes(c.userId);
            return (
              <div key={c.userId} className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <label className="flex min-w-48 flex-1 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => toggle(c.userId, e.target.checked)}
                  />
                  <span>
                    {c.name}
                    <span className="block text-xs text-on-surface-variant">
                      {t('gradings.examiners.capFrom', {
                        rank: rankLabel(c.maxRank, i18n.language),
                        federation: localName(c.federation, i18n.language),
                      })}
                    </span>
                  </span>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="head-examiner"
                    disabled={!checked}
                    checked={head === c.userId}
                    onChange={() => setHead(c.userId)}
                  />
                  {t('gradings.examiners.head')}
                </label>
              </div>
            );
          })}
        </fieldset>
      )}
      {save.isError ? (
        <p role="alert" className="text-sm text-error">
          {errorText(save.error)}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={save.isPending || candidates.isPending}>
          {t('common.save')}
        </Button>
      </DialogFooter>
    </form>
  );
}
