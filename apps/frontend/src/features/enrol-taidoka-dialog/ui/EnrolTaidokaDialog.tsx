import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  enrolInGradingEvent,
  localName,
  useEnrolmentCandidatesQuery,
  useGradingEventMutation,
  type GradingEventRank,
} from '@/entities/grading-event';
import { useErrorMessage } from '@/shared/api';
import { rankLabel } from '@/shared/lib/rank-label';
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui';

export interface EnrolTaidokaDialogProps {
  eventId: string;
  ranks: GradingEventRank[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * For instructors and admins: enrol one of the taidokas they instruct or
 * administer (within the grading's scope) to one of the event's ranks. The
 * rank after the taidoka's latest passed grading is preselected.
 */
export function EnrolTaidokaDialog({
  eventId,
  ranks,
  open,
  onOpenChange,
}: EnrolTaidokaDialogProps): React.ReactElement {
  const { t, i18n } = useTranslation();
  const errorText = useErrorMessage();
  const candidates = useEnrolmentCandidatesQuery(eventId, { enabled: open });
  const enrol = useGradingEventMutation(enrolInGradingEvent);
  const [userId, setUserId] = React.useState('');
  const [rankId, setRankId] = React.useState('');

  const available = (candidates.data ?? []).filter((c) => !c.enrolled);
  // The chosen taidoka's ranks: not those they hold or that are below one they hold.
  const held = available.find((c) => c.userId === userId)?.heldRankIds ?? [];
  const rankOptions = ranks.filter((r) => !held.includes(r.id));

  const chooseUser = (id: string) => {
    setUserId(id);
    const candidate = available.find((c) => c.userId === id);
    if (candidate?.suggestedRankId) setRankId(candidate.suggestedRankId);
    else if (candidate?.heldRankIds.includes(rankId)) setRankId('');
  };

  const close = (next: boolean) => {
    if (!next) {
      setUserId('');
      setRankId('');
      enrol.reset();
    }
    onOpenChange(next);
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !rankId) return;
    enrol.mutate({ eventId, input: { userId, rankId } }, { onSuccess: () => close(false) });
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <form onSubmit={onSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{t('gradings.enrolTaidoka')}</DialogTitle>
          </DialogHeader>
          {candidates.isPending ? (
            <p className="text-sm text-on-surface-variant">{t('common.loading')}</p>
          ) : available.length === 0 ? (
            <p className="text-sm text-on-surface-variant">{t('gradings.noCandidates')}</p>
          ) : (
            <>
              <div className="space-y-1">
                <Label htmlFor="enrol-taidoka-user">{t('gradings.taidoka')}</Label>
                <Select value={userId} onValueChange={chooseUser}>
                  <SelectTrigger id="enrol-taidoka-user">
                    <SelectValue placeholder={t('gradings.chooseTaidoka')} />
                  </SelectTrigger>
                  <SelectContent>
                    {available.map((c) => (
                      <SelectItem key={c.userId} value={c.userId}>
                        {c.name ?? c.email}
                        {c.club ? ` · ${localName(c.club, i18n.language)}` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="enrol-taidoka-rank">{t('gradings.rankToGrade')}</Label>
                <Select value={rankId} onValueChange={setRankId}>
                  <SelectTrigger id="enrol-taidoka-rank">
                    <SelectValue placeholder={t('gradings.chooseRank')} />
                  </SelectTrigger>
                  <SelectContent>
                    {rankOptions.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {rankLabel(r, i18n.language)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {userId && rankOptions.length === 0 ? (
                  <p className="text-sm text-on-surface-variant">
                    {t('gradings.taidokaHoldsAllRanks')}
                  </p>
                ) : null}
              </div>
            </>
          )}
          {enrol.isError ? (
            <p role="alert" className="text-sm text-error">
              {errorText(enrol.error)}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={!userId || !rankId || enrol.isPending}>
              {t('gradings.enrol')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
