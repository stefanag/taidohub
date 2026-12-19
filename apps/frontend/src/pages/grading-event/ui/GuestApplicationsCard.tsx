import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  decideGuestApplication,
  localName,
  useGradingEventMutation,
  useGuestApplicationsQuery,
  type GradingGuestApplication,
} from '@/entities/grading-event';
import { useErrorMessage } from '@/shared/api';
import { formatIsoDate } from '@/shared/lib/grading-readiness';
import { rankLabel } from '@/shared/lib/rank-label';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, FormMessage } from '@/shared/ui';

/**
 * For the grading's examiners, and only them (decision 5): the guests who
 * applied through the shared link and confirmed their address. Approving puts
 * the guest on the list of enrolments.
 */
export function GuestApplicationsCard({ eventId }: { eventId: string }): React.ReactElement | null {
  const { t } = useTranslation();
  const errorText = useErrorMessage();
  const list = useGuestApplicationsQuery(eventId);
  const decide = useGradingEventMutation(decideGuestApplication);
  const rows = list.data ?? [];
  if (list.isPending || (rows.length === 0 && !list.isError)) return null;
  const pending = rows.filter((a) => a.status === 'pending');
  const decided = rows.filter((a) => a.status !== 'pending');

  return (
    <Card data-testid="guest-applications">
      <CardHeader>
        <CardTitle className="text-base font-semibold">
          {t('gradingGuest.applications.title', { count: pending.length })}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {list.isError ? (
          <p role="alert" className="text-sm text-error">
            {errorText(list.error)}
          </p>
        ) : null}
        {pending.length === 0 ? (
          <p className="text-sm text-on-surface-variant">{t('gradingGuest.applications.none')}</p>
        ) : (
          <ul className="space-y-3">
            {pending.map((a) => (
              <li key={a.id} className="rounded-md border p-3" data-testid="guest-application-row">
                <ApplicationDetails application={a} />
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={decide.isPending}
                    onClick={() =>
                      decide.mutate({ eventId, applicationId: a.id, action: 'approve' })
                    }
                  >
                    {t('gradingGuest.applications.approve')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={decide.isPending}
                    onClick={() =>
                      decide.mutate({ eventId, applicationId: a.id, action: 'decline' })
                    }
                  >
                    {t('gradingGuest.applications.decline')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {decided.length > 0 ? (
          <details>
            <summary className="cursor-pointer text-sm">
              {t('gradingGuest.applications.decided', { count: decided.length })}
            </summary>
            <ul className="mt-2 space-y-2">
              {decided.map((a) => (
                <li key={a.id} className="text-sm">
                  <span className="font-medium">
                    {a.firstName} {a.lastName}
                  </span>{' '}
                  <Badge variant="outline">{t(`gradingGuest.status.${a.status}`)}</Badge>
                  {a.decidedByName ? (
                    <span className="text-on-surface-variant"> · {a.decidedByName}</span>
                  ) : null}
                  {a.resultMailFailed ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="ml-2"
                      disabled={decide.isPending}
                      onClick={() =>
                        decide.mutate({ eventId, applicationId: a.id, action: 'resend-result' })
                      }
                    >
                      {t('gradingGuest.applications.resendResult')}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        <FormMessage message={decide.isError ? errorText(decide.error) : undefined} />
      </CardContent>
    </Card>
  );
}

function ApplicationDetails({
  application: a,
}: {
  application: GradingGuestApplication;
}): React.ReactElement {
  const { t, i18n } = useTranslation();
  return (
    <div className="space-y-1 text-sm">
      <p className="font-medium">
        {a.firstName} {a.lastName}
      </p>
      <p className="text-on-surface-variant">
        {[
          formatIsoDate(a.birthDate, i18n.language),
          t(`profile.sex.${a.sex}`),
          a.club ? localName(a.club, i18n.language) : null,
          a.email,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <p>
        {t('gradingGuest.applications.ranks', {
          held: a.heldRank ? rankLabel(a.heldRank, i18n.language) : t('gradingGuest.noRank'),
          rank: rankLabel(a.rank, i18n.language),
        })}
      </p>
    </div>
  );
}
