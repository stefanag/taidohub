import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  resolveGradingCondition,
  useGradingEventMutation,
  type GradingCondition,
} from '@/entities/grading-event';
import { useErrorMessage } from '@/shared/api';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
} from '@/shared/ui';

export interface ResolveGradingConditionProps {
  condition: GradingCondition;
  /** Who the condition is for, and the rank, for the dialog's text. */
  taidokaName: string;
  rank: string;
}

const textareaClass =
  'w-full rounded-sm border border-outline-variant/40 bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-secondary';

/**
 * For the responsible examiner (or another examiner of the grading whose cap
 * reaches the rank): report a condition fulfilled, which registers the rank
 * dated the grading day, or not fulfilled, which leaves the grading failed.
 */
export function ResolveGradingCondition({
  condition,
  taidokaName,
  rank,
}: ResolveGradingConditionProps): React.ReactElement {
  const { t } = useTranslation();
  const errorText = useErrorMessage();
  const resolve = useGradingEventMutation(resolveGradingCondition);
  const [open, setOpen] = React.useState(false);
  const [note, setNote] = React.useState('');

  const onOpenChange = (next: boolean) => {
    if (next) {
      resolve.reset();
      setNote('');
    }
    setOpen(next);
  };

  const choose = (outcome: 'fulfilled' | 'not_fulfilled') =>
    resolve.mutate(
      { conditionId: condition.id, input: { outcome, note: note.trim() || null } },
      { onSuccess: () => setOpen(false) },
    );

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(true)}>
        {t('gradings.conditions.resolve')}
      </Button>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t('gradings.conditions.resolveTitle', { name: taidokaName })}
            </DialogTitle>
            <DialogDescription>
              {t('gradings.conditions.resolveDescription', { name: taidokaName, rank })}
            </DialogDescription>
          </DialogHeader>
          <p className="whitespace-pre-line rounded-sm bg-surface-container p-3 text-sm">
            {condition.description}
          </p>
          <div className="space-y-1">
            <Label htmlFor={`resolve-note-${condition.id}`}>{t('gradings.conditions.note')}</Label>
            <textarea
              id={`resolve-note-${condition.id}`}
              className={textareaClass}
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          {resolve.isError ? (
            <p role="alert" className="text-sm text-error">
              {errorText(resolve.error)}
            </p>
          ) : null}
          <DialogFooter className="flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={resolve.isPending}
              onClick={() => choose('not_fulfilled')}
            >
              {t('gradings.conditions.status.not_fulfilled')}
            </Button>
            <Button type="button" disabled={resolve.isPending} onClick={() => choose('fulfilled')}>
              {t('gradings.conditions.status.fulfilled')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
