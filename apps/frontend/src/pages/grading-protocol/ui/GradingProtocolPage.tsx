import { type GradingThresholds } from '@repo/contracts/grading-checklists';
import { Link, useParams } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { ProtocolReadView } from './ProtocolReadView.js';

import { checklistForm } from '@/entities/grading-checklist';
import {
  localName,
  useGradingEventQuery,
  type GradingEnrolment,
  type GradingEventDetail,
} from '@/entities/grading-event';
import {
  useGradingProtocolsQuery,
  useRejectedChanges,
  useStartGradingProtocol,
  type GradingProtocolsResponse,
} from '@/entities/grading-protocol';
import { useSession } from '@/features/auth-by-email';
import { RecordGradingProtocol, RejectedChanges } from '@/features/record-grading-protocol';
import { ReportGradingResult } from '@/features/report-grading-result';
import { useErrorMessage } from '@/shared/api';
import { useFeatureFlag } from '@/shared/lib/feature-flags';
import { useOnline } from '@/shared/lib/pwa';
import { rankLabel } from '@/shared/lib/rank-label';
import { cn } from '@/shared/lib/utils';
import { Badge, Button, buttonVariants, Card, CardContent } from '@/shared/ui';

/**
 * `/gradings/$eventId/enrolments/$enrolmentId/protocol` (plan
 * 2026-12-10-grading-protocols, phases 3–4). An examiner records their
 * protocol; the head examiner sees the other examiners' marks and approves
 * theirs, then reports the result from it. Once approved, the taidoka and
 * the organisers read the protocol with explanations. The header comes from
 * the enrolment.
 */
export function GradingProtocolPage(): React.ReactElement {
  const { t } = useTranslation();
  const enabled = useFeatureFlag('grading-events');
  const { eventId, enrolmentId } = useParams({
    from: '/_app/gradings/$eventId/enrolments/$enrolmentId/protocol',
  });
  const protocols = useGradingProtocolsQuery(enrolmentId, { enabled });
  const event = useGradingEventQuery(eventId, { enabled });
  const online = useOnline();
  // Approval changes the enrolment (the result dialog starts from the
  // approved protocol's score): reload the grading when it happens.
  const approvedId = protocols.data?.approvedProtocolId ?? null;
  const refetchEvent = event.refetch;
  React.useEffect(() => {
    if (approvedId) void refetchEvent();
  }, [approvedId, refetchEvent]);

  if (!enabled) {
    return (
      <main className="container py-8">
        <p className="text-on-surface-variant">{t('gradings.unavailable')}</p>
      </main>
    );
  }
  if (!online && (protocols.isPending || event.isPending)) {
    return (
      <main className="container py-8">
        <p className="text-on-surface-variant" data-testid="protocol-not-prepared">
          {t('gradings.protocols.offline.notPrepared')}
        </p>
      </main>
    );
  }
  if (protocols.isPending || event.isPending) {
    return (
      <main className="container py-8">
        <p className="text-on-surface-variant">{t('common.loading')}</p>
      </main>
    );
  }
  if (!protocols.data || !event.data) {
    return (
      <main className="container py-8">
        <p role="alert" className="text-error">
          {t('gradings.protocols.notFound')}
        </p>
      </main>
    );
  }
  const enrolment = event.data.enrolments.find((e) => e.id === enrolmentId);
  return (
    <ProtocolView
      // A new taidoka starts with a fresh view: no picked protocol, no drafts.
      key={enrolmentId}
      data={protocols.data}
      neighbours={<TaidokaNavigation event={event.data} enrolmentId={enrolmentId} />}
      thresholds={event.data.gradingThresholds}
      twoStepsPossible={Boolean(enrolment?.twoStepRank)}
      enrolment={enrolment}
      gradingDate={event.data.date}
      fetchedAt={protocols.dataUpdatedAt}
    />
  );
}

/**
 * Previous and next taidoka at this grading whose protocol the caller can
 * open, in the grading page's order, so an examiner moves through the
 * grading without going back to it. Fixed at the foot of the screen on a
 * phone. Text fields save on blur, so leaving through it loses nothing.
 */
function TaidokaNavigation({
  event,
  enrolmentId,
}: {
  event: GradingEventDetail;
  enrolmentId: string;
}): React.ReactElement | null {
  const { t } = useTranslation();
  const meId = useSession().data?.user.id;
  const open = event.enrolments.filter(
    (e) => (event.isExaminer && e.userId !== meId) || e.approvedProtocol,
  );
  const at = open.findIndex((e) => e.id === enrolmentId);
  if (at < 0 || open.length < 2) return null;
  const previous = at > 0 ? open[at - 1] : undefined;
  const next = open[at + 1];
  const name = (e: GradingEnrolment) => e.userName ?? t('gradings.deletedAccount');
  const link = (e: GradingEnrolment, label: string, testId: string) => (
    <Link
      to="/gradings/$eventId/enrolments/$enrolmentId/protocol"
      params={{ eventId: event.id, enrolmentId: e.id }}
      className={cn(buttonVariants({ variant: 'outline' }), 'min-w-0 max-w-[48%] justify-start')}
      data-testid={testId}
    >
      <span className="truncate">{label}</span>
    </Link>
  );
  return (
    <nav
      aria-label={t('gradings.protocols.taidokaNavigation')}
      className="flex items-center justify-between gap-2 border-t border-outline-variant bg-surface/95 py-3 backdrop-blur max-md:sticky max-md:bottom-0 max-md:-mx-4 max-md:px-4 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      data-testid="taidoka-navigation"
    >
      {previous ? (
        link(
          previous,
          t('gradings.protocols.previousTaidoka', { name: name(previous) }),
          'previous-taidoka',
        )
      ) : (
        <span />
      )}
      {next ? (
        link(next, t('gradings.protocols.nextTaidoka', { name: name(next) }), 'next-taidoka')
      ) : (
        <span />
      )}
    </nav>
  );
}

function ProtocolView({
  data,
  neighbours,
  thresholds,
  twoStepsPossible,
  enrolment,
  gradingDate,
  fetchedAt,
}: {
  data: GradingProtocolsResponse;
  neighbours: React.ReactNode;
  thresholds: GradingThresholds;
  twoStepsPossible: boolean;
  enrolment: GradingEnrolment | undefined;
  gradingDate: string;
  fetchedAt: number;
}): React.ReactElement {
  const { t, i18n } = useTranslation();
  const online = useOnline();
  const errorText = useErrorMessage();
  const meId = useSession().data?.user.id;
  const start = useStartGradingProtocol(data.enrolmentId);
  const own = data.protocols.find((p) => p.examinerUserId === meId);
  const others = data.protocols.filter((p) => p !== own);
  const approved = data.protocols.find((p) => p.id === data.approvedProtocolId);
  // Recording while the caller's own protocol is open, or the head examiner
  // has yet to approve; otherwise a protocol to read: the one picked, else
  // the approved one, else the caller's own.
  const recording = own !== undefined && (own.canEdit || data.canApprove);
  const [picked, setPicked] = React.useState<string | null>(null);
  const reading = recording
    ? undefined
    : (data.protocols.find((p) => p.id === picked) ?? approved ?? own);
  // Examiners and organisers see the protocols that are not approved too.
  const listed = others.filter((p) => p.id !== reading?.id);
  const showList = data.protocols.some((p) => p.id !== data.approvedProtocolId);
  // Changes to the caller's protocol the server refused, whatever its state now.
  const rejected = useRejectedChanges(own?.id ?? '');
  const form = checklistForm(data.form, data.formVersion) ?? checklistForm(data.form);
  const name = data.userName ?? t('gradings.deletedAccount');

  return (
    <main className="container max-w-5xl space-y-6 py-8">
      <div className="space-y-2">
        <Link
          to="/gradings/$eventId"
          params={{ eventId: data.eventId }}
          className="text-sm text-primary underline-offset-4 hover:underline"
        >
          {t('gradings.protocols.back')}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">
          {t('gradings.protocols.title', { name })}
        </h1>
        <dl
          className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-4"
          data-testid="protocol-header"
        >
          <div>
            <dt className="text-on-surface-variant">{t('gradings.protocols.club')}</dt>
            <dd>{data.club ? localName(data.club, i18n.language) : '—'}</dd>
          </div>
          <div>
            <dt className="text-on-surface-variant">{t('gradings.protocols.held')}</dt>
            <dd>{data.heldRank ? rankLabel(data.heldRank, i18n.language) : '—'}</dd>
          </div>
          <div>
            <dt className="text-on-surface-variant">{t('gradings.protocols.appliedFor')}</dt>
            <dd>{rankLabel(data.rank, i18n.language)}</dd>
          </div>
          <div>
            <dt className="text-on-surface-variant">{t('gradings.protocols.date')}</dt>
            <dd>{data.date}</dd>
          </div>
        </dl>
      </div>

      {own && form ? <RejectedChanges rejected={rejected} form={form} /> : null}

      {recording ? (
        <RecordGradingProtocol
          data={data}
          protocol={own}
          thresholds={thresholds}
          twoStepsPossible={twoStepsPossible}
          others={data.isHead ? others : []}
          fetchedAt={fetchedAt}
        />
      ) : reading ? (
        <>
          {/* Wait for the reloaded grading to carry the approval, so the
              result dialog starts from the approved protocol's score. */}
          {reading.approvedAt &&
          enrolment?.canReport &&
          enrolment.approvedProtocol?.id === reading.id ? (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-outline-variant p-3">
              <p className="text-sm">{t('gradings.protocols.reportNow')}</p>
              <ReportGradingResult
                enrolment={enrolment}
                gradingDate={gradingDate}
                thresholds={thresholds}
              />
            </div>
          ) : null}
          <ProtocolReadView key={reading.id} data={data} protocol={reading} />
        </>
      ) : data.canRecord ? (
        <Card>
          <CardContent className="space-y-3 pt-6">
            <p className="text-sm">{t('gradings.protocols.startIntro')}</p>
            <Button
              type="button"
              disabled={start.isPending || !online}
              onClick={() => start.mutate()}
            >
              {t('gradings.protocols.start')}
            </Button>
            {!online ? (
              <p className="text-sm text-on-surface-variant">
                {t('gradings.protocols.offline.needsNetwork')}
              </p>
            ) : null}
            {start.isError ? (
              <p role="alert" className="text-sm text-error">
                {errorText(start.error)}
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <p className="text-sm text-on-surface-variant">
          {data.protocols.length === 0
            ? t('gradings.protocols.noneYet')
            : t('gradings.protocols.cannotRecord')}
        </p>
      )}

      {showList && (recording ? others.length > 0 : listed.length > 0) ? (
        <section className="space-y-2" aria-labelledby="other-protocols">
          <h2 id="other-protocols" className="text-lg font-semibold">
            {t('gradings.protocols.others')}
          </h2>
          <ul className="space-y-1" data-testid="other-protocols">
            {(recording ? others : listed).map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{p.examinerName}</span>
                {p.isHead ? <Badge variant="outline">{t('gradings.protocols.head')}</Badge> : null}
                <span>
                  {t('gradings.protocols.scoreLine', {
                    score: p.score.technical,
                    count: p.score.faults,
                  })}
                </span>
                {p.approvedAt ? (
                  <Badge>{t('gradings.protocols.approved')}</Badge>
                ) : p.lockedAt ? (
                  <Badge>{t('gradings.protocols.done')}</Badge>
                ) : null}
                {recording ? null : (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setPicked(p.id)}>
                    {t('gradings.protocols.read')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {neighbours}
    </main>
  );
}
