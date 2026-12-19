import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  setGuestLink,
  useGradingEventMutation,
  type GradingEventDetail,
} from '@/entities/grading-event';
import { useErrorMessage } from '@/shared/api';
import { Button, Card, CardContent, CardHeader, CardTitle, FormMessage, Input } from '@/shared/ui';

/** The absolute URL of a guest link, on this site. */
export function guestLinkUrl(token: string): string {
  return `${window.location.origin}/grading-guest/${token}`;
}

/**
 * For a grading's organisers (plan 2026-12-19-guest-grading-enrolment): the
 * shared link through which taidokas enrol without an account. Renewing it
 * makes the old link stop working; turning it off stops new applications.
 */
export function GuestLinkCard({ event }: { event: GradingEventDetail }): React.ReactElement {
  const { t } = useTranslation();
  const errorText = useErrorMessage();
  const link = useGradingEventMutation(setGuestLink);
  const [copied, setCopied] = React.useState(false);
  const token = event.guestLinkToken;
  const url = token ? guestLinkUrl(token) : null;

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Card data-testid="guest-link">
      <CardHeader>
        <CardTitle className="text-base font-semibold">{t('gradingGuest.link.title')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-on-surface-variant">{t('gradingGuest.link.help')}</p>
        {url ? (
          <>
            <Input
              readOnly
              value={url}
              aria-label={t('gradingGuest.link.url')}
              onFocus={(e) => e.target.select()}
            />
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={() => void copy()}>
                {copied ? t('gradingGuest.link.copied') : t('gradingGuest.link.copy')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={link.isPending}
                onClick={() => link.mutate({ eventId: event.id, on: true })}
              >
                {t('gradingGuest.link.renew')}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={link.isPending}
                onClick={() => link.mutate({ eventId: event.id, on: false })}
              >
                {t('gradingGuest.link.turnOff')}
              </Button>
            </div>
            {!event.enrolmentOpen ? (
              <p className="text-sm text-on-surface-variant">{t('gradingGuest.link.closed')}</p>
            ) : null}
          </>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={link.isPending}
            onClick={() => link.mutate({ eventId: event.id, on: true })}
          >
            {t('gradingGuest.link.turnOn')}
          </Button>
        )}
        {event.pendingGuestApplications ? (
          <p className="text-sm" data-testid="guest-pending-count">
            {t('gradingGuest.link.pending', { count: event.pendingGuestApplications })}
          </p>
        ) : null}
        <FormMessage message={link.isError ? errorText(link.error) : undefined} />
      </CardContent>
    </Card>
  );
}
