import { useQueryClient } from '@tanstack/react-query';
import { CloudCheck, CloudDownload, TriangleAlert } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { canPrepare, gradingKeptId, prepareGrading } from '../model/prepare.js';

import { type GradingEventDetail } from '@/entities/grading-event';
import { useFeatureFlag } from '@/shared/lib/feature-flags';
import { requestPersistentStorage, useKeptSet } from '@/shared/lib/offline';
import { useOnline } from '@/shared/lib/pwa';
import { Button } from '@/shared/ui';

type State =
  | { kind: 'idle' }
  | { kind: 'preparing'; done: number; total: number }
  | { kind: 'failed'; failed: number };

/**
 * On a grading the user examines, from the day before to the day after: it
 * is prepared for offline use when opened with a network, and says when it
 * is ready (offline plan, stage 3). Behind `offline-protocols`.
 */
export function OfflineReadiness({
  event,
  meId,
}: {
  event: GradingEventDetail;
  meId: string | undefined;
}): React.ReactElement | null {
  const enabled = useFeatureFlag('offline-protocols');
  const online = useOnline();
  const client = useQueryClient();
  const { t, i18n } = useTranslation();
  const kept = useKeptSet(gradingKeptId(event.id));
  const [state, setState] = React.useState<State>({ kind: 'idle' });
  const [storage, setStorage] = React.useState<boolean | null>(null);
  const [run, setRun] = React.useState(0);
  const eligible = enabled && canPrepare(event);

  React.useEffect(() => {
    if (!eligible || !online) return;
    let cancelled = false;
    void (async () => {
      setStorage(await requestPersistentStorage());
      const failed = await prepareGrading(client, event, meId, (done, total) => {
        if (!cancelled) setState({ kind: 'preparing', done, total });
      });
      if (!cancelled) setState(failed > 0 ? { kind: 'failed', failed } : { kind: 'idle' });
    })();
    return () => {
      cancelled = true;
    };
    // Prepare once per visit (and on "Try again"), not on every refetch of
    // the grading, so `event` itself is left out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eligible, online, event.id, meId, run, client]);

  if (!enabled || (!eligible && !kept)) return null;

  const time = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language, { dateStyle: 'short', timeStyle: 'short' });

  let icon = <CloudDownload aria-hidden className="size-4 shrink-0" />;
  let text: string;
  if (state.kind === 'preparing') {
    text = t('gradings.offline.preparing', { done: state.done, total: state.total });
  } else if (state.kind === 'failed') {
    icon = <TriangleAlert aria-hidden className="size-4 shrink-0 text-error" />;
    text = t('gradings.offline.failed', { count: state.failed });
  } else if (kept?.preparedAt) {
    icon = <CloudCheck aria-hidden className="size-4 shrink-0" />;
    text = t('gradings.offline.ready', { time: time(kept.preparedAt) });
  } else if (!online) {
    icon = <TriangleAlert aria-hidden className="size-4 shrink-0 text-error" />;
    text = t('gradings.offline.notReady');
  } else {
    text = t('gradings.offline.preparing', { done: 0, total: 0 });
  }

  return (
    <div
      className="space-y-1 rounded-lg border border-outline-variant p-3 text-sm"
      data-testid="offline-readiness"
    >
      <div className="flex flex-wrap items-center gap-2">
        {icon}
        <span role="status">{text}</span>
        {state.kind === 'failed' && online ? (
          <Button type="button" size="sm" variant="outline" onClick={() => setRun((n) => n + 1)}>
            {t('gradings.offline.retry')}
          </Button>
        ) : null}
      </div>
      {storage === false ? (
        <p className="text-on-surface-variant">{t('gradings.offline.storageNotKept')}</p>
      ) : null}
    </div>
  );
}
