import { useQuery } from '@tanstack/react-query';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { GuestApplicationSummary } from './GuestApplicationSummary.js';
import { GuestPage } from './GuestPage.js';

import { confirmGuestApplication } from '@/entities/grading-event';
import { useErrorMessage } from '@/shared/api';

/** Where the confirmation link in a guest's email lands: confirms the address once. */
export function GradingGuestConfirmPage({ token }: { token: string }): React.ReactElement {
  const { t } = useTranslation();
  const errorText = useErrorMessage();
  // Confirming twice is harmless: the server answers the application either way.
  const confirm = useQuery({
    queryKey: ['grading-guest', 'confirm', token],
    queryFn: () => confirmGuestApplication(token),
    retry: false,
    staleTime: Infinity,
  });
  return (
    <GuestPage title={t('gradingGuest.confirmTitle')}>
      {confirm.isPending ? (
        <p className="text-sm text-on-surface-variant">{t('common.loading')}</p>
      ) : confirm.isError ? (
        <p role="alert" className="text-sm">
          {errorText(confirm.error)}
        </p>
      ) : (
        <GuestApplicationSummary view={confirm.data} />
      )}
    </GuestPage>
  );
}
