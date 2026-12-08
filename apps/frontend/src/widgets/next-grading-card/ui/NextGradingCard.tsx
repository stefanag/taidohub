import { Link } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { GradingEventSummary, useNextGradingEventQuery } from '@/entities/grading-event';
import { EnrolInGrading } from '@/features/enrol-in-grading';
import { useFeatureFlag } from '@/shared/lib/feature-flags';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui';

/**
 * Dashboard card for the next grading the user can see: when and where, and
 * either "Enrolled (rank)" or the rank choice and an Enrol button. Renders
 * nothing with the flag off or when no grading is coming up.
 */
export function NextGradingCard(): React.ReactElement | null {
  const { t } = useTranslation();
  const enabled = useFeatureFlag('grading-events');
  const next = useNextGradingEventQuery({ enabled });
  const event = next.data?.event;
  if (!enabled || !event) return null;

  return (
    <Card data-testid="next-grading-card">
      <CardHeader>
        <CardTitle className="text-base font-semibold">{t('gradings.nextTitle')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <GradingEventSummary event={event} />
        <EnrolInGrading event={event} compact />
        <Link
          to="/gradings/$eventId"
          params={{ eventId: event.id }}
          className="inline-block text-sm text-primary-strong underline underline-offset-2"
        >
          {t('gradings.details')}
        </Link>
      </CardContent>
    </Card>
  );
}
