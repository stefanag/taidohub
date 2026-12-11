import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { useFeatureFlag } from '@/shared/lib/feature-flags';
import { GradingConditionsList } from '@/widgets/grading-conditions-list';

/** `/gradings/conditions`: the active conditions the examiner follows up. */
export function GradingConditionsPage(): React.ReactElement {
  const { t } = useTranslation();
  const enabled = useFeatureFlag('grading-events');
  return (
    <main className="container space-y-6 py-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight" data-tour="page-grading-conditions">
          {t('gradings.conditions.title')}
        </h1>
        <p className="text-sm text-on-surface-variant">
          {t('gradings.conditions.pageDescription')}
        </p>
      </div>
      {enabled ? (
        <GradingConditionsList scope="responsible" emptyText={t('gradings.conditions.none')} />
      ) : (
        <p className="text-on-surface-variant">{t('gradings.unavailable')}</p>
      )}
    </main>
  );
}
