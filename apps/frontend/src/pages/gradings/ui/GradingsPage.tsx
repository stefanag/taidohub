import { Link } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  GradingEventSummary,
  useGradingConditionsQuery,
  useGradingEventsQuery,
  type GradingEvent,
} from '@/entities/grading-event';
import { useMyMembershipsQuery } from '@/entities/me';
import { useSession } from '@/features/auth-by-email';
import { useFeatureFlag } from '@/shared/lib/feature-flags';
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  buttonVariants,
} from '@/shared/ui';
import { GradingConditionsList } from '@/widgets/grading-conditions-list';

type When = 'upcoming' | 'past';

/**
 * Gradings the user can see: upcoming (soonest first) and past (newest
 * first). Instructors and admins also get a "New grading" button.
 */
export function GradingsPage(): React.ReactElement {
  const { t } = useTranslation();
  const enabled = useFeatureFlag('grading-events');
  const [when, setWhen] = React.useState<When>('upcoming');
  const session = useSession();
  const role = (session.data?.user as { role?: string } | undefined)?.role;
  const { data: memberships = [] } = useMyMembershipsQuery();
  const canCreate =
    role === 'sysadmin' ||
    memberships.some((m) => m.role === 'orgadmin' || m.role === 'instructor');

  if (!enabled) {
    return (
      <main className="container py-8">
        <p className="text-on-surface-variant">{t('gradings.unavailable')}</p>
      </main>
    );
  }

  return (
    <main className="container py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight" data-tour="page-gradings">
          {t('gradings.title')}
        </h1>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/gradings/checklists/$form"
            params={{ form: 'tai_in' }}
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('gradings.checklists.open')}
          </Link>
          {canCreate ? (
            <Link to="/gradings/new" className={buttonVariants()}>
              {t('gradings.new')}
            </Link>
          ) : null}
        </div>
      </div>
      <OwnConditions />
      <Tabs value={when} onValueChange={(v) => setWhen(v as When)}>
        <TabsList>
          <TabsTrigger value="upcoming">{t('gradings.upcoming')}</TabsTrigger>
          <TabsTrigger value="past">{t('gradings.past')}</TabsTrigger>
        </TabsList>
        <TabsContent value="upcoming">
          <GradingList when="upcoming" />
        </TabsContent>
        <TabsContent value="past">
          <GradingList when="past" />
        </TabsContent>
      </Tabs>
    </main>
  );
}

/** The user's own open conditions, when they have any. */
function OwnConditions(): React.ReactElement | null {
  const { t } = useTranslation();
  const { data } = useGradingConditionsQuery('own');
  if (!data || data.length === 0) return null;
  return (
    <Card className="mb-6" data-testid="own-conditions">
      <CardHeader>
        <CardTitle className="text-base font-semibold">
          {t('gradings.conditions.ownTitle')}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <GradingConditionsList scope="own" />
      </CardContent>
    </Card>
  );
}

function GradingList({ when }: { when: When }): React.ReactElement {
  const { t } = useTranslation();
  const { data, isPending, isError } = useGradingEventsQuery(when);
  if (isPending) return <p className="mt-4 text-on-surface-variant">{t('common.loading')}</p>;
  if (isError)
    return (
      <p role="alert" className="mt-4 text-error">
        {t('common.unknownError')}
      </p>
    );
  if (data.length === 0)
    return (
      <p className="mt-4 text-on-surface-variant" data-testid="gradings-empty">
        {when === 'upcoming' ? t('gradings.noneUpcoming') : t('gradings.nonePast')}
      </p>
    );
  return (
    <ul className="mt-4 grid gap-4 md:grid-cols-2" aria-label={t('gradings.title')}>
      {data.map((e) => (
        <li key={e.id}>
          <GradingRow event={e} />
        </li>
      ))}
    </ul>
  );
}

function GradingRow({ event }: { event: GradingEvent }): React.ReactElement {
  const { t } = useTranslation();
  return (
    <Card data-testid="grading-row">
      <CardContent className="space-y-3 pt-6">
        <div className="flex flex-wrap gap-2">
          {event.status !== 'published' ? (
            <Badge variant="outline">{t(`gradings.status.${event.status}`)}</Badge>
          ) : null}
          {event.myEnrolment ? <Badge>{t('gradings.enrolled')}</Badge> : null}
        </div>
        <GradingEventSummary event={event} />
        <Link
          to="/gradings/$eventId"
          params={{ eventId: event.id }}
          className="inline-block text-sm text-primary-strong underline underline-offset-2"
        >
          {t('gradings.details')}
        </Link>
      </CardContent>
    </Card>
  );
}
