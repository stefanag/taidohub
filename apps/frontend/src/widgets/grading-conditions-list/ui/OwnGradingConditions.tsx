import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { GradingConditionsList } from './GradingConditionsList.js';

import { useGradingConditionsQuery } from '@/entities/grading-event';
import { useFeatureFlag } from '@/shared/lib/feature-flags';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui';

/**
 * The user's own open conditions (conditional passes not yet resolved), as
 * a card on the gradings page. Renders nothing when there are none.
 */
export function OwnGradingConditionsCard(): React.ReactElement | null {
  const { t } = useTranslation();
  const { data } = useGradingConditionsQuery('own');
  if (!data || data.length === 0) return null;
  return (
    <Card className="mb-6" data-testid="own-conditions">
      <CardHeader>
        <CardTitle className="text-base font-semibold">
          {t('gradings.conditions.ownTitle')}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <GradingConditionsList scope="own" />
      </CardContent>
    </Card>
  );
}

/**
 * The user's own open conditions on the dashboard: each conditional pass
 * with what must still be shown or redone and its deadline. Renders
 * nothing when there are none, or with grading events turned off.
 */
export function OwnGradingConditionsSection(): React.ReactElement | null {
  const enabled = useFeatureFlag('grading-events');
  return enabled ? <OwnConditionsSection /> : null;
}

function OwnConditionsSection(): React.ReactElement | null {
  const { t } = useTranslation();
  const { data } = useGradingConditionsQuery('own');
  if (!data || data.length === 0) return null;
  return (
    <section
      aria-labelledby="own-conditions-heading"
      className="flex flex-col gap-3"
      data-testid="dashboard-own-conditions"
    >
      <h2 id="own-conditions-heading" className="m-0 text-xl font-extrabold text-primary">
        {t('gradings.conditions.ownTitle')}
      </h2>
      <p className="m-0 max-w-2xl text-sm text-on-surface-variant">
        {t('dashboard.conditions.intro', { count: data.length })}
      </p>
      <div className="rounded-lg bg-surface-container-lowest p-5 shadow-sm">
        <GradingConditionsList scope="own" />
      </div>
    </section>
  );
}
