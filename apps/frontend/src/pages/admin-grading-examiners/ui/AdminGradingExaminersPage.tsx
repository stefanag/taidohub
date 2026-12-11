import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  localName,
  revokeGradingExaminer,
  useExaminerFederationsQuery,
  useGradingEventMutation,
  useGradingExaminersQuery,
  type GradingEventOrganiserOption,
} from '@/entities/grading-event';
import { AppointGradingExaminerForm } from '@/features/appoint-grading-examiner';
import { useErrorMessage } from '@/shared/api';
import { useFeatureFlag } from '@/shared/lib/feature-flags';
import { formatIsoDate } from '@/shared/lib/grading-readiness';
import { rankLabel } from '@/shared/lib/rank-label';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui';

/**
 * A federation's register of official examiners (plan 2026-12-08 §4
 * "Examiner register"), for its orgadmins and sysadmins: appoint, change the
 * cap, revoke.
 */
export function AdminGradingExaminersPage(): React.ReactElement {
  const { t, i18n } = useTranslation();
  const enabled = useFeatureFlag('grading-events');
  const federations = useExaminerFederationsQuery({ enabled });
  const [chosenId, setChosenId] = React.useState('');
  const list = federations.data ?? [];
  const federation = list.find((f) => f.id === chosenId) ?? (list.length > 0 ? list[0]! : null);

  if (!enabled) {
    return (
      <main className="container py-8">
        <p className="text-on-surface-variant">{t('gradings.unavailable')}</p>
      </main>
    );
  }

  return (
    <main className="container space-y-6 py-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight" data-tour="page-grading-examiners">
          {t('gradings.examiners.registerTitle')}
        </h1>
        <p className="text-sm text-on-surface-variant">
          {t('gradings.examiners.registerDescription')}
        </p>
      </div>
      {federations.isPending ? (
        <p className="text-on-surface-variant">{t('common.loading')}</p>
      ) : !federation ? (
        <p className="text-on-surface-variant" data-testid="examiners-no-federation">
          {t('gradings.examiners.noFederation')}
        </p>
      ) : (
        <>
          {list.length > 1 ? (
            <div className="max-w-sm space-y-1">
              <Label htmlFor="examiner-federation">{t('gradings.examiners.federation')}</Label>
              <Select value={federation.id} onValueChange={setChosenId}>
                <SelectTrigger id="examiner-federation">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {list.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {localName(f, i18n.language)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          <Register federation={federation} />
        </>
      )}
    </main>
  );
}

function Register({ federation }: { federation: GradingEventOrganiserOption }): React.ReactElement {
  const { t, i18n } = useTranslation();
  const errorText = useErrorMessage();
  const examiners = useGradingExaminersQuery(federation.id);
  const revoke = useGradingEventMutation(revokeGradingExaminer);
  const [confirming, setConfirming] = React.useState<string | null>(null);

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">
            {t('gradings.examiners.appointTitle')}
          </CardTitle>
          <CardDescription>{t('gradings.examiners.appointDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          <AppointGradingExaminerForm key={federation.id} federation={federation} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">
            {t('gradings.examiners.listTitle', {
              federation: localName(federation, i18n.language),
            })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {examiners.isPending ? (
            <p className="text-sm text-on-surface-variant">{t('common.loading')}</p>
          ) : (examiners.data ?? []).length === 0 ? (
            <p className="text-sm text-on-surface-variant">{t('gradings.examiners.none')}</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-outline-variant/40">
                  <th scope="col" className="py-2 pr-3 font-medium">
                    {t('gradings.examiners.member')}
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    {t('gradings.examiners.cap')}
                  </th>
                  <th scope="col" className="py-2 pr-3 font-medium">
                    {t('gradings.examiners.appointedOn')}
                  </th>
                  <th scope="col" className="py-2">
                    <span className="sr-only">{t('gradings.actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {examiners.data!.map((a) => (
                  <tr
                    key={a.id}
                    className="border-b border-outline-variant/20"
                    data-testid="examiner-row"
                  >
                    <td className="py-2 pr-3">
                      {a.name ?? a.email}
                      <span className="block text-xs text-on-surface-variant">{a.email}</span>
                    </td>
                    <td className="py-2 pr-3">{rankLabel(a.maxRank, i18n.language)}</td>
                    <td className="py-2 pr-3">
                      {formatIsoDate(a.appointedAt.slice(0, 10), i18n.language)}
                    </td>
                    <td className="py-2 text-right">
                      {confirming === a.id ? (
                        <span className="inline-flex gap-2">
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            disabled={revoke.isPending}
                            onClick={() =>
                              revoke.mutate(a.id, { onSuccess: () => setConfirming(null) })
                            }
                          >
                            {t('gradings.examiners.confirmRevoke')}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setConfirming(null)}
                          >
                            {t('common.cancel')}
                          </Button>
                        </span>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setConfirming(a.id)}
                        >
                          {t('gradings.examiners.revoke')}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {revoke.isError ? (
            <p role="alert" className="mt-2 text-sm text-error">
              {errorText(revoke.error)}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </>
  );
}
