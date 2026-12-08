import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { daysUntil, localToday } from '../lib/deadline.js';

import { formatIsoDate } from '@/shared/lib/grading-readiness';

/**
 * A condition's deadline with the days left ("in 5 days", "today"), or how
 * long it is overdue in the error colour once it has passed (plan §4
 * "Conditions").
 */
export function DeadlineBadge({ deadline }: { deadline: string }): React.ReactElement {
  const { t, i18n } = useTranslation();
  const days = daysUntil(deadline, localToday());
  const date = formatIsoDate(deadline, i18n.language);
  if (days < 0) {
    return (
      <span className="font-medium text-error" data-testid="deadline" data-overdue="true">
        {date} · {t('gradings.conditions.overdue', { count: -days })}
      </span>
    );
  }
  const relative = new Intl.RelativeTimeFormat(i18n.language, { numeric: 'auto' }).format(
    days,
    'day',
  );
  return (
    <span data-testid="deadline">
      {date} · {relative}
    </span>
  );
}
