import { type GradingThresholds } from '@repo/contracts/grading-checklists';
import { Link, useParams } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { localName, useGradingEventQuery } from '@/entities/grading-event';
import {
  useGradingProtocolsQuery,
  useStartGradingProtocol,
  type GradingProtocolsResponse,
} from '@/entities/grading-protocol';
import { useSession } from '@/features/auth-by-email';
import { RecordGradingProtocol } from '@/features/record-grading-protocol';
import { useErrorMessage } from '@/shared/api';
import { useFeatureFlag } from '@/shared/lib/feature-flags';
import { rankLabel } from '@/shared/lib/rank-label';
import { Badge, Button, Card, CardContent } from '@/shared/ui';

/**
 * `/gradings/$eventId/enrolments/$enrolmentId/protocol`: an examiner records
 * their protocol of one enrolment (plan 2026-12-10-grading-protocols, phase
 * 3). The header comes from the enrolment; the other examiners' protocols
 * are listed with their scores.
 */
export function GradingProtocolPage(): React.ReactElement {
  const { t } = useTranslation();
  const enabled = useFeatureFlag('grading-events');
  const { eventId, enrolmentId } = useParams({
    from: '/_app/gradings/$eventId/enrolments/$enrolmentId/protocol',
  });
  const protocols = useGradingProtocolsQuery(enrolmentId, { enabled });
  const event = useGradingEventQuery(eventId, { enabled });

  if (!enabled) {
    return (
      <main className="container py-8">
        <p className="text-on-surface-variant">{t('gradings.unavailable')}</p>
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
      data={protocols.data}
      thresholds={event.data.gradingThresholds}
      twoStepsPossible={Boolean(enrolment?.twoStepRank)}
    />
  );
}

function ProtocolView({
  data,
  thresholds,
  twoStepsPossible,
}: {
  data: GradingProtocolsResponse;
  thresholds: GradingThresholds;
  twoStepsPossible: boolean;
}): React.ReactElement {
  const { t, i18n } = useTranslation();
  const errorText = useErrorMessage();
  const meId = useSession().data?.user.id;
  const start = useStartGradingProtocol(data.enrolmentId);
  const own = data.protocols.find((p) => p.examinerUserId === meId);
  const others = data.protocols.filter((p) => p !== own);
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

      {own ? (
        <RecordGradingProtocol
          data={data}
          protocol={own}
          thresholds={thresholds}
          twoStepsPossible={twoStepsPossible}
        />
      ) : data.canRecord ? (
        <Card>
          <CardContent className="space-y-3 pt-6">
            <p className="text-sm">{t('gradings.protocols.startIntro')}</p>
            <Button type="button" disabled={start.isPending} onClick={() => start.mutate()}>
              {t('gradings.protocols.start')}
            </Button>
            {start.isError ? (
              <p role="alert" className="text-sm text-error">
                {errorText(start.error)}
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <p className="text-sm text-on-surface-variant">{t('gradings.protocols.cannotRecord')}</p>
      )}

      {others.length > 0 ? (
        <section className="space-y-2" aria-labelledby="other-protocols">
          <h2 id="other-protocols" className="text-lg font-semibold">
            {t('gradings.protocols.others')}
          </h2>
          <ul className="space-y-1" data-testid="other-protocols">
            {others.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{p.examinerName}</span>
                {p.isHead ? <Badge variant="outline">{t('gradings.protocols.head')}</Badge> : null}
                <span>
                  {t('gradings.protocols.scoreLine', {
                    score: p.score.technical,
                    count: p.score.faults,
                  })}
                </span>
                {p.lockedAt ? <Badge>{t('gradings.protocols.done')}</Badge> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
