import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  claimGuestGrading,
  GradingEventSummary,
  useGuestGradingClaimsQuery,
} from '@/entities/grading-event';
import { useErrorMessage } from '@/shared/api';
import { useFeatureFlag } from '@/shared/lib/feature-flags';
import { rankLabel } from '@/shared/lib/rank-label';
import { Button, FormMessage } from '@/shared/ui';

/**
 * Gradings the user enrolled in as a guest with the email of their account
 * (plan 2026-12-19-guest-grading-enrolment, decision 3). Attaching one moves
 * it to the account and registers a pass in the grading history. Shown only
 * when there is something to attach.
 */
export function GuestGradingClaims(): React.ReactElement | null {
  const { t, i18n } = useTranslation();
  const errorText = useErrorMessage();
  const enabled = useFeatureFlag('guest-grading-enrolment');
  const claims = useGuestGradingClaimsQuery({ enabled });
  const qc = useQueryClient();
  const claim = useMutation({
    mutationFn: claimGuestGrading,
    // The grading moves to the account: its history and gradings change too.
    onSuccess: () => void qc.invalidateQueries(),
  });
  if (!enabled || !claims.data || claims.data.length === 0) return null;

  return (
    <section
      aria-labelledby="guest-claims-heading"
      className="rounded-md border bg-surface p-4"
      data-testid="guest-grading-claims"
    >
      <h2 id="guest-claims-heading" className="m-0 text-lg font-bold text-primary">
        {t('gradingGuest.claims.title')}
      </h2>
      <p className="mt-1 text-sm text-on-surface-variant">{t('gradingGuest.claims.help')}</p>
      <ul className="mt-3 space-y-3">
        {claims.data.map((c) => (
          <li
            key={c.applicationId}
            className="flex flex-wrap items-start justify-between gap-3 rounded-md border p-3"
          >
            <div className="min-w-0 space-y-1">
              <GradingEventSummary event={{ ...c.event, organisation: c.event.organiser }} />
              <p className="text-sm">
                {t(c.passed ? 'gradingGuest.claims.passed' : 'gradingGuest.claims.enrolled', {
                  rank: rankLabel(c.rank, i18n.language),
                })}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              disabled={claim.isPending}
              onClick={() => claim.mutate(c.applicationId)}
            >
              {t('gradingGuest.claims.attach')}
            </Button>
          </li>
        ))}
      </ul>
      <FormMessage message={claim.isError ? errorText(claim.error) : undefined} />
    </section>
  );
}
