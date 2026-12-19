import { CalendarDays, MapPin } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { localName } from '../lib/names.js';

import type { GradingEvent, LocalisedNames } from '@repo/contracts/grading-events';

import { formatIsoDate } from '@/shared/lib/grading-readiness';

/** Date, time, place and organiser of a grading, as one compact block. */
export function GradingEventSummary({
  event,
}: {
  event: Pick<GradingEvent, 'title' | 'date' | 'startsAt' | 'location'> & {
    organisation: LocalisedNames;
  };
}): React.ReactElement {
  const { t, i18n } = useTranslation();
  return (
    <div className="space-y-1 text-sm">
      {event.title ? <p className="font-medium">{event.title}</p> : null}
      <p className="flex items-center gap-2">
        <CalendarDays className="h-4 w-4 text-on-surface-variant" aria-hidden="true" />
        <span data-testid="grading-date">
          {formatIsoDate(event.date, i18n.language)}
          {event.startsAt ? ` ${t('gradings.at')} ${event.startsAt}` : ''}
        </span>
      </p>
      {event.location ? (
        <p className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-on-surface-variant" aria-hidden="true" />
          {event.location}
        </p>
      ) : null}
      <p className="text-on-surface-variant">
        {t('gradings.organisedBy', { organisation: localName(event.organisation, i18n.language) })}
      </p>
    </div>
  );
}
