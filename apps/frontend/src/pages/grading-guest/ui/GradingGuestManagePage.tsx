import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { GuestApplicationSummary } from './GuestApplicationSummary.js';
import { GuestPage } from './GuestPage.js';

import { getGuestApplication, withdrawGuestApplication } from '@/entities/grading-event';
import { useErrorMessage } from '@/shared/api';
import { Button, FormMessage } from '@/shared/ui';

/** Where the guest sees their application and can withdraw it before the grading day. */
export function GradingGuestManagePage({ token }: { token: string }): React.ReactElement {
  const { t } = useTranslation();
  const errorText = useErrorMessage();
  const qc = useQueryClient();
  const key = ['grading-guest', 'manage', token];
  const view = useQuery({ queryKey: key, queryFn: () => getGuestApplication(token), retry: false });
  const [confirming, setConfirming] = React.useState(false);
  const withdraw = useMutation({
    mutationFn: () => withdrawGuestApplication(token),
    onSuccess: (data) => qc.setQueryData(key, data),
  });
  return (
    <GuestPage title={t('gradingGuest.manageTitle')}>
      {view.isPending ? (
        <p className="text-sm text-on-surface-variant">{t('common.loading')}</p>
      ) : view.isError ? (
        <p role="alert" className="text-sm">
          {errorText(view.error)}
        </p>
      ) : (
        <>
          <GuestApplicationSummary view={view.data} />
          {view.data.canWithdraw ? (
            confirming ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="destructive"
                  disabled={withdraw.isPending}
                  onClick={() => withdraw.mutate()}
                >
                  {t('gradingGuest.confirmWithdraw')}
                </Button>
                <Button type="button" variant="outline" onClick={() => setConfirming(false)}>
                  {t('common.cancel')}
                </Button>
              </div>
            ) : (
              <Button type="button" variant="outline" onClick={() => setConfirming(true)}>
                {t('gradingGuest.withdraw')}
              </Button>
            )
          ) : null}
          <FormMessage message={withdraw.isError ? errorText(withdraw.error) : undefined} />
        </>
      )}
    </GuestPage>
  );
}
