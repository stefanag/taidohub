import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  appointGradingExaminer,
  useExaminerCandidatesQuery,
  useGradingEventMutation,
  type GradingEventOrganiserOption,
} from '@/entities/grading-event';
import { useErrorMessage } from '@/shared/api';
import { rankLabel } from '@/shared/lib/rank-label';
import {
  Button,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui';

export interface AppointGradingExaminerFormProps {
  federation: GradingEventOrganiserOption;
}

/**
 * Appoint an examiner in a federation's register, or change an examiner's
 * cap: a member of the federation or its clubs, and the highest rank they may
 * grade to. Choosing a member prefills the cap with the rank of their latest
 * passed grading, which the federation can change (plan §9 D1).
 */
export function AppointGradingExaminerForm({
  federation,
}: AppointGradingExaminerFormProps): React.ReactElement {
  const { t, i18n } = useTranslation();
  const errorText = useErrorMessage();
  const candidates = useExaminerCandidatesQuery(federation.id);
  const appoint = useGradingEventMutation(appointGradingExaminer);
  const [userId, setUserId] = React.useState('');
  const [maxRankId, setMaxRankId] = React.useState('');

  const chooseUser = (id: string) => {
    setUserId(id);
    const latest = candidates.data?.find((c) => c.userId === id)?.latestRankId;
    if (latest && federation.ranks.some((r) => r.id === latest)) setMaxRankId(latest);
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || !maxRankId) return;
    appoint.mutate(
      { organisationId: federation.id, userId, maxRankId },
      {
        onSuccess: () => {
          setUserId('');
          setMaxRankId('');
        },
      },
    );
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
      <div className="min-w-56 flex-1 space-y-1">
        <Label htmlFor="appoint-examiner-user">{t('gradings.examiners.member')}</Label>
        <Select value={userId} onValueChange={chooseUser}>
          <SelectTrigger id="appoint-examiner-user">
            <SelectValue placeholder={t('gradings.examiners.chooseMember')} />
          </SelectTrigger>
          <SelectContent>
            {(candidates.data ?? []).map((c) => (
              <SelectItem key={c.userId} value={c.userId}>
                {c.name ?? c.email}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="min-w-48 flex-1 space-y-1">
        <Label htmlFor="appoint-examiner-cap">{t('gradings.examiners.cap')}</Label>
        <Select value={maxRankId} onValueChange={setMaxRankId}>
          <SelectTrigger id="appoint-examiner-cap">
            <SelectValue placeholder={t('gradings.chooseRank')} />
          </SelectTrigger>
          <SelectContent>
            {federation.ranks.map((r) => (
              <SelectItem key={r.id} value={r.id}>
                {rankLabel(r, i18n.language)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button type="submit" disabled={!userId || !maxRankId || appoint.isPending}>
        {t('gradings.examiners.appoint')}
      </Button>
      {appoint.isError ? (
        <p role="alert" className="w-full text-sm text-error">
          {errorText(appoint.error)}
        </p>
      ) : null}
    </form>
  );
}
