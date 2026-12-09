import { CheckCircle2 } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  enrolInGradingEvent,
  useGradingEventMutation,
  withdrawGradingEnrolment,
  type GradingEvent,
} from '@/entities/grading-event';
import { useErrorMessage } from '@/shared/api';
import { rankLabel } from '@/shared/lib/rank-label';
import {
  Button,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui';

export interface EnrolInGradingProps {
  event: GradingEvent;
  /** Shown in the dashboard card; the event page lists enrolments itself. */
  compact?: boolean;
}

/**
 * The caller's own enrolment in a grading: "Enrolled (rank)" when they
 * already are, else a rank choice and an Enrol button when they may enrol,
 * else why not (closed, or not in the grading's scope). The suggested rank
 * (the one after the latest passed grading) is preselected.
 */
export function EnrolInGrading({
  event,
  compact = false,
}: EnrolInGradingProps): React.ReactElement {
  const { t, i18n } = useTranslation();
  const errorText = useErrorMessage();
  const enrol = useGradingEventMutation(enrolInGradingEvent);
  const withdraw = useGradingEventMutation(withdrawGradingEnrolment);
  // Ranks the taidoka holds, or that are below one they hold, can't be graded to.
  const ranks = event.ranks.filter((r) => !event.heldRankIds.includes(r.id));
  const [rankId, setRankId] = React.useState(
    event.suggestedRankId ?? (ranks.length === 1 ? ranks[0]!.id : ''),
  );
  const selectId = `enrol-rank-${event.id}`;

  if (event.myEnrolment) {
    const mine = event.myEnrolment;
    return (
      <div className="space-y-2">
        <p
          className="flex items-center gap-2 text-sm font-medium text-primary-strong"
          data-testid="grading-enrolled"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          {t('gradings.enrolledAs', { rank: rankLabel(mine.rank, i18n.language) })}
        </p>
        {!compact && mine.canWithdraw ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={withdraw.isPending}
            onClick={() => withdraw.mutate({ eventId: event.id, enrolmentId: mine.id })}
          >
            {t('gradings.withdraw')}
          </Button>
        ) : null}
        {withdraw.isError ? (
          <p role="alert" className="text-sm text-error">
            {errorText(withdraw.error)}
          </p>
        ) : null}
      </div>
    );
  }

  if (!event.canEnrolSelf) {
    return (
      <p className="text-sm text-on-surface-variant" data-testid="grading-cannot-enrol">
        {event.status === 'cancelled'
          ? t('gradings.cancelled')
          : !event.enrolmentOpen
            ? t('gradings.enrolmentClosed')
            : ranks.length === 0
              ? t('gradings.allRanksHeld')
              : t('gradings.notInScope')}
      </p>
    );
  }

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rankId) return;
    enrol.mutate({ eventId: event.id, input: { rankId } });
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
      <div className="min-w-48 flex-1 space-y-1">
        <Label htmlFor={selectId}>{t('gradings.rankToGrade')}</Label>
        <Select value={rankId} onValueChange={setRankId}>
          <SelectTrigger id={selectId}>
            <SelectValue placeholder={t('gradings.chooseRank')} />
          </SelectTrigger>
          <SelectContent>
            {ranks.map((r) => (
              <SelectItem key={r.id} value={r.id}>
                {rankLabel(r, i18n.language)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button type="submit" disabled={!rankId || enrol.isPending}>
        {t('gradings.enrol')}
      </Button>
      {enrol.isError ? (
        <p role="alert" className="w-full text-sm text-error">
          {errorText(enrol.error)}
        </p>
      ) : null}
    </form>
  );
}
