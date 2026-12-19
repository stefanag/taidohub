import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { GradingEventSummary, type GradingGuestApplicationView } from '@/entities/grading-event';
import { rankLabel } from '@/shared/lib/rank-label';
import { Badge } from '@/shared/ui';

/** A guest's application: the grading, the rank and where it stands. */
export function GuestApplicationSummary({
  view,
}: {
  view: GradingGuestApplicationView;
}): React.ReactElement {
  const { t, i18n } = useTranslation();
  return (
    <div className="space-y-3" data-testid="guest-application">
      <GradingEventSummary event={{ ...view.event, organisation: view.event.organiser }} />
      <p className="text-sm">
        {t('gradingGuest.applicationFor', {
          name: `${view.firstName} ${view.lastName}`,
          rank: rankLabel(view.rank, i18n.language),
        })}
      </p>
      <p className="text-sm">
        <Badge variant={view.status === 'approved' ? 'default' : 'outline'}>
          {t(`gradingGuest.status.${view.status}`)}
        </Badge>
      </p>
      <p className="text-sm text-on-surface-variant">
        {t(`gradingGuest.statusHelp.${view.status}`)}
      </p>
    </div>
  );
}
