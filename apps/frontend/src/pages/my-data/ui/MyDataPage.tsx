import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Printer } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { listBeltRanksQueryOptions } from '@/entities/belt-rank';
import { localName } from '@/entities/grading-event';
import { usePatternsQuery } from '@/entities/pattern';
import { useTechniquesQuery } from '@/entities/technique';
import { useAccountExportQuery } from '@/features/export-own-data';
import { formatIsoDate } from '@/shared/lib/grading-readiness';
import { rankLabel } from '@/shared/lib/rank-label';
import { Button, DataList } from '@/shared/ui';

/**
 * A printable summary of the user's own grading history, grading results and training log,
 * from the same export as the JSON download. "Print" uses the browser's
 * print dialog, which can save as PDF: no PDF library involved.
 */
export function MyDataPage(): React.ReactElement {
  const { t, i18n } = useTranslation();
  const data = useAccountExportQuery();
  const ranks = useQuery(listBeltRanksQueryOptions());
  const techniques = useTechniquesQuery();
  const patterns = usePatternsQuery();

  const names = React.useMemo(() => {
    const m = new Map<string, string>();
    for (const x of techniques.data ?? []) m.set(x.id, x.nameRomaji);
    for (const x of patterns.data ?? []) m.set(x.id, x.nameRomaji);
    return m;
  }, [techniques.data, patterns.data]);
  const rankName = (id: string) => {
    const rank = ranks.data?.find((r) => r.id === id);
    return rank ? rankLabel(rank, i18n.language) : id;
  };
  const date = (iso: string) => formatIsoDate(iso.slice(0, 10), i18n.language);
  const orgName = (o: { nameEn: string; nameSv: string; nameFi: string }) =>
    localName(o, i18n.language);

  if (data.isPending)
    return <main className="p-4 md:p-8 text-on-surface-variant">{t('common.loading')}</main>;
  if (data.isError) {
    return (
      <main className="p-4 md:p-8">
        <p role="alert" className="text-sm text-destructive">
          {t('common.unknownError')}
        </p>
      </main>
    );
  }
  const d = data.data;
  const history = [...d.gradingHistory].sort((a, b) => b.date.localeCompare(a.date));
  const top = 'align-top';

  return (
    <main className="mx-auto max-w-[900px] space-y-8 p-4 md:p-8 print:max-w-none print:p-0">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-headline text-3xl font-extrabold tracking-tight text-primary">
            {t('myData.title')}
          </h1>
          <p className="text-sm break-words text-on-surface-variant">
            {d.account.name ? `${d.account.name} · ` : ''}
            {d.account.email} · {t('myData.exportedAt', { date: date(d.exportedAt) })}
          </p>
        </div>
        <Button variant="outline" className="print:hidden" onClick={() => window.print()}>
          <Printer aria-hidden />
          {t('myData.print')}
        </Button>
      </header>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t('myData.gradingHistory')}</h2>
        {history.length === 0 ? (
          <p className="text-sm text-on-surface-variant">{t('myData.noGradings')}</p>
        ) : (
          <DataList
            data-testid="my-data-gradings"
            rows={history}
            rowKey={(h) => h.id}
            columns={[
              { id: 'date', header: t('myData.date'), cell: (h) => date(h.date), className: top },
              {
                id: 'rank',
                header: t('myData.rank'),
                card: 'title',
                className: top,
                cell: (h) => (
                  <>
                    {rankName(h.rankId)}
                    {h.organisationName ? (
                      <span className="text-on-surface-variant"> · {h.organisationName}</span>
                    ) : null}
                  </>
                ),
              },
              {
                id: 'result',
                header: t('myData.result'),
                cell: (h) => t(`myData.results.${h.result}`),
                className: top,
              },
              {
                id: 'status',
                header: t('myData.status'),
                cell: (h) => (h.verified ? t('myData.verified') : t('myData.selfReported')),
                className: top,
              },
            ]}
          />
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t('myData.gradingResults')}</h2>
        {d.gradingResults.length === 0 ? (
          <p className="text-sm text-on-surface-variant">{t('myData.noGradingResults')}</p>
        ) : (
          <DataList
            data-testid="my-data-grading-results"
            rows={d.gradingResults}
            rowKey={(g) => g.enrolmentId}
            columns={[
              {
                id: 'date',
                header: t('myData.date'),
                cell: (g) => date(g.event.date),
                className: top,
              },
              {
                id: 'grading',
                header: t('myData.grading'),
                card: 'title',
                className: top,
                cell: (g) => (
                  <>
                    {g.event.title ?? orgName(g.event.organisation)}
                    {g.event.title ? (
                      <span className="text-on-surface-variant">
                        {' '}
                        · {orgName(g.event.organisation)}
                      </span>
                    ) : null}
                  </>
                ),
              },
              {
                id: 'rank',
                header: t('myData.rank'),
                cell: (g) => rankLabel(g.rank, i18n.language),
                className: top,
              },
              {
                id: 'result',
                header: t('myData.result'),
                className: top,
                cell: (g) => (
                  <>
                    {g.withdrawnAt
                      ? t('myData.withdrawn')
                      : g.result
                        ? t(`gradings.results.${g.result}`)
                        : t('myData.noResultYet')}
                    {g.score !== null
                      ? ` · ${t('gradings.results.scoreValue', { score: g.score })}`
                      : ''}
                    {g.condition ? (
                      <span className="block text-on-surface-variant">
                        {g.condition.description} ·{' '}
                        {t(`gradings.conditions.status.${g.condition.status}`)}
                      </span>
                    ) : null}
                    {g.protocol ? (
                      <span className="block" data-testid="my-data-protocol">
                        <Link
                          to="/gradings/$eventId/enrolments/$enrolmentId/protocol"
                          params={{ eventId: g.event.id, enrolmentId: g.enrolmentId }}
                          className="text-primary underline-offset-4 hover:underline print:no-underline"
                        >
                          {t('myData.protocol', {
                            name: g.protocol.examinerName,
                            score: g.protocol.technicalScore,
                          })}
                        </Link>
                      </span>
                    ) : null}
                  </>
                ),
              },
            ]}
          />
        )}
        {d.examinerAppointments.length > 0 ? (
          <p className="text-sm">
            {t('myData.examinerAppointments')}:{' '}
            {d.examinerAppointments
              .map((a) =>
                t('gradings.examiners.appointment', {
                  federation: orgName(a.organisation),
                  rank: rankLabel(a.maxRank, i18n.language),
                }),
              )
              .join('; ')}
          </p>
        ) : null}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t('myData.trainingLog')}</h2>
        {d.trainingSessions.length === 0 ? (
          <p className="text-sm text-on-surface-variant">{t('myData.noSessions')}</p>
        ) : (
          <DataList
            data-testid="my-data-sessions"
            rows={d.trainingSessions}
            rowKey={(x) => x.id}
            columns={[
              {
                id: 'date',
                header: t('myData.date'),
                cell: (x) => date(x.date),
                card: 'title',
                className: top,
              },
              {
                id: 'kind',
                header: t('trainingLog.form.kind'),
                cell: (x) => t(`trainingLog.kind.${x.kind}`),
                className: top,
              },
              {
                id: 'duration',
                header: t('trainingLog.form.duration'),
                cell: (x) => x.durationMinutes ?? '',
                className: top,
              },
              {
                id: 'items',
                header: t('trainingLog.form.items'),
                cell: (x) =>
                  x.items
                    .map((i) => names.get(i.contentId) ?? t('trainingLog.removedItem'))
                    .join(', '),
                className: top,
              },
              {
                id: 'notes',
                header: t('trainingLog.form.notes'),
                cell: (x) => x.notes ?? '',
                className: `${top} whitespace-pre-wrap`,
              },
            ]}
          />
        )}
      </section>
    </main>
  );
}
