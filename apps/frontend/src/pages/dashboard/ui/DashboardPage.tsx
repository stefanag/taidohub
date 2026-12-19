import { Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { GuestGradingClaims } from './GuestGradingClaims.js';

import { useMyMembershipsQuery, useSession } from '@/entities/me';
import { JoinClubButton } from '@/features/join-club';
import { PracticeReminders, RankStatusCard } from '@/features/next-rank-card';
import { QuoteCard } from '@/features/quote-card';
import { TrainingGoalCard } from '@/features/training-goal';
import { useFeatureFlag } from '@/shared/lib/feature-flags';
import { formatIsoDate, todayIso } from '@/shared/lib/grading-readiness';
import { buttonVariants } from '@/shared/ui';
import { AttentionList } from '@/widgets/attention-list';
import { OwnGradingConditionsSection } from '@/widgets/grading-conditions-list';
import { NextGradingCard } from '@/widgets/next-grading-card';

/**
 * The signed-in user's overview (docs/superpowers/plans/2026-12-16-dashboard-and-quotes.md):
 * their current rank and progress beside a quote from their club, then what
 * needs their attention as instructor or admin, then their own training.
 *
 * Users without any club membership (typically self-registered) get a short
 * note that their gradings are self-reported until a club verifies them,
 * with a button beside it to ask a club to let them join. A user who
 * passed a grading with conditions sees those conditions, with their
 * deadlines, until they are resolved.
 */
export function DashboardPage(): React.ReactElement {
  const { t, i18n } = useTranslation();
  const session = useSession();
  const memberships = useMyMembershipsQuery();
  const trainingLog = useFeatureFlag('training-log');
  const withoutClub = memberships.isSuccess && memberships.data.length === 0;
  const name = session.data?.user?.name?.split(' ')[0];

  return (
    <main className="container py-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-8">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="m-0 mb-1 font-label text-xs tracking-[0.14em] text-tertiary uppercase">
              {formatIsoDate(todayIso(), i18n.language)}
            </p>
            <h1
              className="m-0 text-2xl font-extrabold tracking-tight text-primary md:text-3xl"
              data-tour="page-dashboard"
            >
              {name ? t('dashboard.greeting', { name }) : t('dashboard.title')}
            </h1>
          </div>
          {trainingLog ? (
            <Link to="/training" className={buttonVariants({ variant: 'secondary' })}>
              <Plus aria-hidden />
              {t('dashboard.logSession')}
            </Link>
          ) : null}
        </header>

        {withoutClub ? (
          <div className="flex flex-wrap items-center gap-3 rounded-md bg-tertiary-container p-3 text-sm text-on-tertiary-container">
            <p role="note" className="m-0 min-w-0 flex-[1_1_320px]">
              {t('dashboard.withoutClub')}
            </p>
            <JoinClubButton className="shrink-0" />
          </div>
        ) : null}

        <section aria-label={t('dashboard.status.label')} className="flex flex-wrap gap-6">
          <div className="min-w-0 flex-[2_1_520px]">
            <RankStatusCard />
          </div>
          <QuoteCard className="min-w-0 flex-[1_1_300px]" />
        </section>

        <GuestGradingClaims />

        <OwnGradingConditionsSection />

        <AttentionList />

        <section aria-labelledby="training-heading" className="flex flex-col gap-4">
          <h2 id="training-heading" className="m-0 text-xl font-extrabold text-primary">
            {t('dashboard.training.title')}
          </h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <NextGradingCard />
            <TrainingGoalCard />
            <PracticeReminders />
          </div>
        </section>
      </div>
    </main>
  );
}
