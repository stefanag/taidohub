import { Link, useNavigate, useParams } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { GuestApplicationsCard } from './GuestApplicationsCard.js';
import { GuestLinkCard } from './GuestLinkCard.js';

import {
  DeadlineBadge,
  deleteGradingEvent,
  GradingEventSummary,
  localName,
  useGradingEventMutation,
  useGradingEventQuery,
  withdrawGradingEnrolment,
  type GradingEventDetail,
} from '@/entities/grading-event';
import { HelpHint } from '@/entities/help';
import { useSession } from '@/features/auth-by-email';
import { EnrolInGrading } from '@/features/enrol-in-grading';
import { EnrolTaidokaDialog } from '@/features/enrol-taidoka-dialog';
import { OfflineReadiness } from '@/features/prepare-grading-offline';
import { ReportGradingResult } from '@/features/report-grading-result';
import { ResolveGradingCondition } from '@/features/resolve-grading-condition';
import { SetGradingExaminersDialog } from '@/features/set-grading-examiners';
import { useErrorMessage } from '@/shared/api';
import { useFeatureFlag } from '@/shared/lib/feature-flags';
import { useOnline } from '@/shared/lib/pwa';
import { rankLabel } from '@/shared/lib/rank-label';
import {
  Badge,
  Button,
  buttonVariants,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataList,
} from '@/shared/ui';

/**
 * One grading: when and where, the ranks it offers, the user's own
 * enrolment, the enrolments the user may see, and — for its organisers —
 * edit, delete and enrolling other taidokas.
 */
export function GradingEventPage(): React.ReactElement {
  const { t } = useTranslation();
  const enabled = useFeatureFlag('grading-events');
  const { eventId } = useParams({ from: '/_app/gradings/$eventId/' });
  const { data: event, isPending } = useGradingEventQuery(eventId, { enabled });
  const online = useOnline();

  if (!enabled) {
    return (
      <main className="container py-8">
        <p className="text-on-surface-variant">{t('gradings.unavailable')}</p>
      </main>
    );
  }
  if (isPending && !online) {
    return (
      <main className="container py-8">
        <p className="text-on-surface-variant">{t('gradings.offline.notReady')}</p>
      </main>
    );
  }
  if (isPending) {
    return (
      <main className="container py-8">
        <p className="text-on-surface-variant">{t('common.loading')}</p>
      </main>
    );
  }
  if (!event) {
    return (
      <main className="container py-8">
        <p role="alert" className="text-error">
          {t('gradings.notFound')}
        </p>
      </main>
    );
  }
  return <GradingEventView event={event} />;
}

function GradingEventView({ event }: { event: GradingEventDetail }): React.ReactElement {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const meId = useSession().data?.user.id;
  const errorText = useErrorMessage();
  const [enrolOpen, setEnrolOpen] = React.useState(false);
  const [examinersOpen, setExaminersOpen] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const remove = useGradingEventMutation(deleteGradingEvent);
  const withdraw = useGradingEventMutation(withdrawGradingEnrolment);
  const guests = useFeatureFlag('guest-grading-enrolment');

  const onDelete = () =>
    remove.mutate(event.id, { onSuccess: () => void navigate({ to: '/gradings' }) });

  return (
    <main className="container space-y-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">
            {event.title ?? t('gradings.untitled')}
          </h1>
          {event.status !== 'published' ? (
            <Badge variant="outline">{t(`gradings.status.${event.status}`)}</Badge>
          ) : null}
        </div>
        {event.canManage ? (
          <div className="flex gap-2">
            <Link
              to="/gradings/$eventId/edit"
              params={{ eventId: event.id }}
              className={buttonVariants({ variant: 'outline' })}
            >
              {t('common.edit')}
            </Link>
            {event.enrolmentCount === 0 ? (
              confirmDelete ? (
                <>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={onDelete}
                    disabled={remove.isPending}
                  >
                    {t('gradings.confirmDelete')}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setConfirmDelete(false)}>
                    {t('common.cancel')}
                  </Button>
                </>
              ) : (
                <Button type="button" variant="outline" onClick={() => setConfirmDelete(true)}>
                  {t('common.delete')}
                </Button>
              )
            ) : null}
          </div>
        ) : null}
      </div>
      {remove.isError ? (
        <p role="alert" className="text-sm text-error">
          {errorText(remove.error)}
        </p>
      ) : null}
      <OfflineReadiness event={event} meId={meId} />

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">{t('gradings.when')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <GradingEventSummary event={{ ...event, title: null }} />
            {event.notes ? <p className="whitespace-pre-line text-sm">{event.notes}</p> : null}
            <div>
              <p className="text-sm font-medium">{t('gradings.ranksOffered')}</p>
              <p className="text-sm text-on-surface-variant">
                {event.ranks.map((r) => rankLabel(r, i18n.language)).join(', ')}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1 text-base font-semibold">
              {t('gradings.myEnrolment')}
              <HelpHint hint="enrolment" topic={t('gradings.myEnrolment')} article="gradings" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <EnrolInGrading event={event} />
          </CardContent>
        </Card>
      </div>

      {guests && event.canManage ? <GuestLinkCard event={event} /> : null}
      {guests && event.isExaminer ? <GuestApplicationsCard eventId={event.id} /> : null}

      <Card data-testid="grading-examiners">
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle className="text-base font-semibold">{t('gradings.examiners.title')}</CardTitle>
          {event.canManage ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setExaminersOpen(true)}
            >
              {t('gradings.examiners.set')}
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {event.examiners.length === 0 ? (
            <p className="text-sm text-on-surface-variant">{t('gradings.examiners.noneAtEvent')}</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {event.examiners.map((x) => (
                <li key={x.userId}>
                  {x.name ?? t('gradings.deletedAccount')}
                  {x.isHead ? (
                    <Badge variant="secondary" className="ml-2">
                      {t('gradings.examiners.head')}
                    </Badge>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle className="text-base font-semibold">
            {t('gradings.enrolments', { count: event.enrolmentCount })}
          </CardTitle>
          {event.canEnrolOthers && event.enrolmentOpen ? (
            <Button type="button" variant="outline" size="sm" onClick={() => setEnrolOpen(true)}>
              {t('gradings.enrolTaidoka')}
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {event.enrolments.length === 0 ? (
            <p className="text-sm text-on-surface-variant">{t('gradings.noEnrolmentsVisible')}</p>
          ) : (
            <DataList
              rows={event.enrolments}
              rowKey={(en) => en.id}
              rowTestId="grading-enrolment"
              actionsLabel={t('gradings.actions')}
              cardActionsAt="bottom"
              actions={(en) => (
                <div className="flex flex-wrap justify-end gap-2 max-md:justify-start">
                  {(event.isExaminer && en.userId !== meId) || en.approvedProtocol ? (
                    <Link
                      to="/gradings/$eventId/enrolments/$enrolmentId/protocol"
                      params={{ eventId: event.id, enrolmentId: en.id }}
                      className={buttonVariants({ variant: 'outline', size: 'sm' })}
                    >
                      {event.isExaminer && en.userId !== meId
                        ? t('gradings.protocols.open')
                        : t('gradings.protocols.show')}
                    </Link>
                  ) : null}
                  {en.canReport ? (
                    <ReportGradingResult
                      enrolment={en}
                      gradingDate={event.date}
                      thresholds={event.gradingThresholds}
                    />
                  ) : null}
                  {en.condition?.canResolve ? (
                    <ResolveGradingCondition
                      condition={en.condition}
                      taidokaName={en.userName ?? t('gradings.deletedAccount')}
                      rank={rankLabel(en.rank, i18n.language)}
                    />
                  ) : null}
                  {en.canWithdraw ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={withdraw.isPending}
                      onClick={() => withdraw.mutate({ eventId: event.id, enrolmentId: en.id })}
                    >
                      {t('gradings.withdraw')}
                    </Button>
                  ) : null}
                </div>
              )}
              columns={[
                {
                  id: 'taidoka',
                  header: t('gradings.taidoka'),
                  card: 'title',
                  cell: (en) => (
                    <>
                      {en.userName ?? t('gradings.deletedAccount')}
                      {en.isGuest ? (
                        <Badge variant="outline" className="ml-2" data-testid="guest-badge">
                          {t('gradingGuest.guest')}
                        </Badge>
                      ) : null}
                    </>
                  ),
                  className: 'align-top',
                },
                {
                  id: 'club',
                  header: t('gradings.club'),
                  cell: (en) => (en.club ? localName(en.club, i18n.language) : '—'),
                  className: 'align-top',
                },
                {
                  id: 'rank',
                  header: t('gradings.rankToGrade'),
                  cell: (en) => rankLabel(en.rank, i18n.language),
                  className: 'align-top',
                },
                {
                  id: 'result',
                  header: t('gradings.results.title'),
                  className: 'align-top',
                  cell: (en) => (
                    <>
                      <span data-testid="grading-result">
                        {en.result ? (
                          <Badge variant={en.result === 'fail' ? 'outline' : 'default'}>
                            {t(`gradings.results.${en.result}`)}
                          </Badge>
                        ) : (
                          '—'
                        )}
                      </span>
                      {en.twoSteps && en.twoStepRank ? (
                        <span
                          className="ml-2 text-xs text-on-surface-variant"
                          data-testid="grading-two-steps"
                        >
                          {t('gradings.results.twoStepsTo', {
                            rank: rankLabel(en.twoStepRank, i18n.language),
                          })}
                        </span>
                      ) : null}
                      {en.score !== null ? (
                        <span className="ml-2 text-xs text-on-surface-variant">
                          {t('gradings.results.scoreValue', { score: en.score })}
                        </span>
                      ) : null}
                      {en.condition ? (
                        <div className="mt-1 space-y-1 text-xs" data-testid="grading-condition">
                          <p className="whitespace-pre-line">{en.condition.description}</p>
                          {en.condition.status === 'active' ? (
                            <DeadlineBadge deadline={en.condition.deadline} />
                          ) : (
                            <p className="text-on-surface-variant">
                              {t(`gradings.conditions.status.${en.condition.status}`)}
                              {en.condition.resolvedByName
                                ? ` · ${en.condition.resolvedByName}`
                                : ''}
                              {en.condition.resolutionNote
                                ? ` · ${en.condition.resolutionNote}`
                                : ''}
                            </p>
                          )}
                        </div>
                      ) : null}
                    </>
                  ),
                },
              ]}
            />
          )}
          {withdraw.isError ? (
            <p role="alert" className="mt-2 text-sm text-error">
              {errorText(withdraw.error)}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {event.canManage ? (
        <SetGradingExaminersDialog
          eventId={event.id}
          current={event.examiners}
          open={examinersOpen}
          onOpenChange={setExaminersOpen}
        />
      ) : null}
      {event.canEnrolOthers ? (
        <EnrolTaidokaDialog
          eventId={event.id}
          ranks={event.ranks}
          open={enrolOpen}
          onOpenChange={setEnrolOpen}
        />
      ) : null}
    </main>
  );
}
