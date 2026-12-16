import { Link } from '@tanstack/react-router';
import { BadgeCheck, CalendarDays, Dumbbell } from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { useNextRank } from '../lib/useNextRank.js';

import type { ShogoTitle } from '@/entities/shogo-title';

import { useNextGradingEventQuery } from '@/entities/grading-event';
import { useSession } from '@/entities/me';
import { useProgressListQuery } from '@/entities/progress';
import { useRequirementsQuery } from '@/entities/rank-requirement';
import {
  countSessionsThisWeek,
  useTrainingGoalQuery,
  useTrainingSessionsQuery,
  weekStart,
} from '@/entities/training-log';
import { useFeatureFlag } from '@/shared/lib/feature-flags';
import { formatIsoDate, todayIso } from '@/shared/lib/grading-readiness';
import { rankLabel } from '@/shared/lib/rank-label';
import { calculateRankProgress } from '@/shared/lib/rankProgress';
import { BeltGraphic } from '@/shared/ui/belt-graphic';

/** The shogo title's name in the interface language, else English. */
function shogoTitleName(title: ShogoTitle, language: string): string {
  const lang = language.slice(0, 2);
  const local = lang === 'sv' ? title.nameSv : lang === 'fi' ? title.nameFi : title.nameEn;
  return local || title.nameEn;
}

const eyebrow = 'm-0 font-label text-[11px] tracking-[0.2em] uppercase text-[#d6e3ff]';
const footnote =
  'flex items-center gap-2 font-label text-xs tracking-[0.06em] uppercase text-[#d6e3ff]';

/**
 * The dashboard's status card for the signed-in user: the current rank with
 * the rank's own picture from the belt catalog (or the belt drawn in its
 * colours), whether the club has verified it, the progress towards the next
 * rank, and this week's training and the next grading at the foot.
 */
export function RankStatusCard(): React.ReactElement {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  const session = useSession();
  const userId = session.data?.user?.id ?? '';
  const trainingOn = useFeatureFlag('training-log');
  const gradingsOn = useFeatureFlag('grading-events');

  const {
    currentRank,
    currentRankDate,
    currentRankVerified,
    currentShogo,
    nextRank,
    isPending,
    isError,
  } = useNextRank(userId);
  const shogoName = currentShogo ? shogoTitleName(currentShogo, language) : null;
  const requirements = useRequirementsQuery(nextRank?.id ?? null);
  const techniques = useProgressListQuery('technique');
  const patterns = useProgressListQuery('pattern');
  const progress = React.useMemo(
    () =>
      requirements.data
        ? calculateRankProgress(requirements.data, techniques.data ?? [], patterns.data ?? [])
        : { ready: 0, total: 0, pct: 0 },
    [requirements.data, techniques.data, patterns.data],
  );

  const today = todayIso();
  const goal = useTrainingGoalQuery({ enabled: trainingOn });
  const sessions = useTrainingSessionsQuery({ from: weekStart(today) }, { enabled: trainingOn });
  const next = useNextGradingEventQuery({ enabled: gradingsOn });
  const done = countSessionsThisWeek(sessions.data ?? [], today);
  const perWeek = goal.data?.sessionsPerWeek ?? null;
  const nextDate = gradingsOn ? (next.data?.event?.date ?? null) : null;

  return (
    <article
      data-testid="rank-status-card"
      className="relative flex flex-col gap-6 overflow-hidden rounded-xl bg-[linear-gradient(135deg,#2D5FA2_0%,#1b3a6b_100%)] p-6 text-white shadow-[0_18px_40px_-18px_rgba(27,58,107,0.55)] md:p-8"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -top-16 -right-16 size-64 rounded-full bg-white/5"
      />
      {isPending ? (
        <p className="relative m-0 text-sm text-[#d6e3ff]">{t('nextRank.loading')}</p>
      ) : isError ? (
        <p role="alert" className="relative m-0 text-sm">
          {t('common.unknownError')}
        </p>
      ) : !currentRank ? (
        <div className="relative flex flex-col gap-2">
          <p className={eyebrow}>{t('dashboard.status.eyebrow')}</p>
          <p className="m-0 text-lg font-semibold">{t('nextRank.noRankYet')}</p>
          <Link to="/grading-history" className="text-sm text-secondary underline">
            {t('dashboard.status.addGrading')}
          </Link>
        </div>
      ) : (
        <>
          <div className="relative flex items-start justify-between gap-4">
            <div className="flex min-w-0 flex-col gap-1.5">
              <p className={eyebrow}>{t('dashboard.status.eyebrow')}</p>
              <h2
                className="m-0 text-2xl font-extrabold tracking-tight md:text-3xl"
                data-testid="current-rank-name"
              >
                {rankLabel(currentRank, language)}
              </h2>
              {currentShogo ? (
                <p
                  className="m-0 flex items-baseline gap-2 text-base font-semibold text-secondary"
                  data-testid="current-shogo"
                >
                  {shogoName}
                  <span lang="ja" className="text-sm font-normal text-[#d6e3ff]">
                    {currentShogo.nameJa}
                  </span>
                </p>
              ) : null}
              <p className="m-0 text-sm text-[#d6e3ff]">
                {currentRankDate
                  ? t('dashboard.status.gradedOn', {
                      date: formatIsoDate(currentRankDate, language),
                    })
                  : null}
                {currentRankVerified ? null : ` · ${t('dashboard.status.selfReported')}`}
              </p>
            </div>
            {currentRankVerified ? (
              <span
                className="flex size-12 flex-none items-center justify-center rounded-full bg-secondary text-[#594400] shadow-lg"
                title={t('dashboard.status.verified')}
              >
                <BadgeCheck className="size-6" aria-label={t('dashboard.status.verified')} />
              </span>
            ) : null}
          </div>

          <div className="relative flex h-28 items-center justify-center rounded-lg bg-white/[0.07] p-4">
            {currentShogo?.imageUrl ? (
              // A shogo title is worn as its own belt: its uploaded picture, else
              // the belt drawn from the title's visuals.
              <img
                src={currentShogo.imageUrl}
                alt={t('dashboard.status.beltAlt', { rank: shogoName })}
                className="max-h-full max-w-full object-contain"
                data-testid="current-shogo-image"
              />
            ) : currentShogo ? (
              <div
                role="img"
                aria-label={t('dashboard.status.beltAlt', { rank: shogoName })}
                className="w-full max-w-sm"
                data-testid="current-shogo-belt"
              >
                <BeltGraphic {...currentShogo.visuals} />
              </div>
            ) : currentRank.imageUrl ? (
              <img
                src={currentRank.imageUrl}
                alt={t('dashboard.status.beltAlt', { rank: rankLabel(currentRank, language) })}
                className="max-h-full max-w-full object-contain"
                data-testid="current-rank-image"
              />
            ) : (
              <div
                role="img"
                aria-label={t('dashboard.status.beltAlt', {
                  rank: rankLabel(currentRank, language),
                })}
                className="w-full max-w-sm"
              >
                <BeltGraphic {...currentRank.visuals} />
              </div>
            )}
          </div>

          <div className="relative flex flex-col gap-2.5">
            {!nextRank ? (
              <p className="m-0 text-sm">{t('nextRank.atHighest')}</p>
            ) : progress.total === 0 ? (
              <p className="m-0 text-sm text-[#d6e3ff]">
                {t('dashboard.status.progressTo', { rank: rankLabel(nextRank, language) })}:{' '}
                {t('nextRank.noRequirements')}
              </p>
            ) : (
              <>
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="m-0 font-label text-xs tracking-[0.14em] text-[#d6e3ff] uppercase">
                      {t('dashboard.status.progressTo', { rank: rankLabel(nextRank, language) })}
                    </p>
                    <p className="m-0 mt-1 text-sm">
                      {t('dashboard.status.requirementsMet', {
                        ready: progress.ready,
                        total: progress.total,
                      })}{' '}
                      ·{' '}
                      <Link to="/progression" className="text-secondary underline">
                        {t('dashboard.status.seeRemaining')}
                      </Link>
                    </p>
                  </div>
                  <p
                    className="m-0 font-label text-3xl leading-none font-bold text-secondary"
                    data-testid="rank-progress-pct"
                  >
                    {progress.pct}%
                  </p>
                </div>
                <div
                  role="progressbar"
                  aria-label={t('dashboard.status.progressTo', {
                    rank: rankLabel(nextRank, language),
                  })}
                  aria-valuenow={progress.pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-3.5 rounded-full bg-[#14305a] p-0.5"
                >
                  <div
                    className="h-full rounded-full bg-secondary"
                    style={{ width: `${progress.pct}%` }}
                  />
                </div>
              </>
            )}
          </div>
        </>
      )}

      {(trainingOn && goal.data) || nextDate ? (
        <div className="relative flex flex-wrap justify-between gap-3 border-t border-white/15 pt-4">
          {trainingOn && goal.data ? (
            <span className={footnote} data-testid="status-week">
              <Dumbbell aria-hidden className="size-4 text-secondary" />
              {perWeek
                ? t('trainingGoal.thisWeek', { done, goal: perWeek })
                : t('trainingGoal.thisWeekNoGoal', { count: done })}
            </span>
          ) : null}
          {nextDate ? (
            <span className={footnote} data-testid="status-next-grading">
              <CalendarDays aria-hidden className="size-4 text-secondary" />
              {t('dashboard.status.nextGrading', { date: formatIsoDate(nextDate, language) })}
            </span>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
