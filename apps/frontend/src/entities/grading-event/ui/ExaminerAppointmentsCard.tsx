import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { useMyExaminerAppointmentsQuery } from '../lib/hooks.js';
import { localName } from '../lib/names.js';

import { useFeatureFlag } from '@/shared/lib/feature-flags';
import { rankLabel } from '@/shared/lib/rank-label';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui';

/**
 * The signed-in user's examiner appointments, on their profile: which
 * federation appointed them and the highest rank they may grade to. Renders
 * nothing with the flag off or when they have none.
 */
export function ExaminerAppointmentsCard(): React.ReactElement | null {
  const { t, i18n } = useTranslation();
  const enabled = useFeatureFlag('grading-events');
  const { data } = useMyExaminerAppointmentsQuery({ enabled });
  if (!enabled || !data || data.length === 0) return null;
  return (
    <Card className="max-w-2xl" data-testid="examiner-appointments">
      <CardHeader>
        <CardTitle>{t('gradings.examiners.mineTitle')}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-1 text-sm">
          {data.map((a) => (
            <li key={a.id}>
              {t('gradings.examiners.appointment', {
                federation: localName(a.organisation, i18n.language),
                rank: rankLabel(a.maxRank, i18n.language),
              })}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
