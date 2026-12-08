import { Link } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  DeadlineBadge,
  localName,
  useGradingConditionsQuery,
  type GradingConditionListItem,
} from '@/entities/grading-event';
import { ResolveGradingCondition } from '@/features/resolve-grading-condition';
import { formatIsoDate } from '@/shared/lib/grading-readiness';
import { rankLabel } from '@/shared/lib/rank-label';

export interface GradingConditionsListProps {
  /** `responsible`: the conditions the user follows up as examiner. `own`: their own as taidoka. */
  scope: 'responsible' | 'own';
  /** Shown when there are none; omit to render nothing then. */
  emptyText?: string;
}

/**
 * Active conditions of conditional passes, soonest deadline first, each with
 * the days left or how long it is overdue (plan §4 "Conditions"). For the
 * examiner, each can be resolved from the list.
 */
export function GradingConditionsList({
  scope,
  emptyText,
}: GradingConditionsListProps): React.ReactElement | null {
  const { t } = useTranslation();
  const { data, isPending, isError } = useGradingConditionsQuery(scope);
  if (isPending) {
    return emptyText ? <p className="text-on-surface-variant">{t('common.loading')}</p> : null;
  }
  if (isError) {
    return (
      <p role="alert" className="text-error">
        {t('common.unknownError')}
      </p>
    );
  }
  if (data.length === 0) {
    return emptyText ? (
      <p className="text-on-surface-variant" data-testid="conditions-empty">
        {emptyText}
      </p>
    ) : null;
  }
  return (
    <ul className="space-y-3" aria-label={t('gradings.conditions.title')}>
      {data.map((item) => (
        <ConditionItem key={item.condition.id} item={item} scope={scope} />
      ))}
    </ul>
  );
}

function ConditionItem({
  item,
  scope,
}: {
  item: GradingConditionListItem;
  scope: 'responsible' | 'own';
}): React.ReactElement {
  const { t, i18n } = useTranslation();
  const rank = rankLabel(item.rank, i18n.language);
  const name = item.taidokaName ?? t('gradings.deletedAccount');
  return (
    <li
      className="rounded-sm border border-outline-variant/40 p-3 text-sm"
      data-testid="condition-item"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <p className="font-medium">{scope === 'responsible' ? `${name} · ${rank}` : rank}</p>
          <p className="text-on-surface-variant">
            <Link
              to="/gradings/$eventId"
              params={{ eventId: item.event.id }}
              className="underline underline-offset-2"
            >
              {item.event.title ?? t('gradings.untitled')}
            </Link>
            {` · ${formatIsoDate(item.event.date, i18n.language)} · ${localName(item.event.organisation, i18n.language)}`}
          </p>
        </div>
        {item.condition.canResolve ? (
          <ResolveGradingCondition condition={item.condition} taidokaName={name} rank={rank} />
        ) : null}
      </div>
      <p className="mt-2 whitespace-pre-line">{item.condition.description}</p>
      <p className="mt-1">
        {t('gradings.conditions.deadline')}: <DeadlineBadge deadline={item.condition.deadline} />
      </p>
    </li>
  );
}
