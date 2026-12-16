import { Link } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { useAttentionQuery, type AttentionItem } from '@/entities/attention';
import { JoinRequestsReview } from '@/features/review-join-requests';
import { formatIsoDate } from '@/shared/lib/grading-readiness';

/**
 * "Att hantera": what needs the signed-in user's attention, as cards with a
 * count and a link to where it is handled. Join requests are decided right
 * here, in the card below the list. Renders nothing when nothing needs
 * attention, so a taidoka without such tasks sees no empty section.
 */
export function AttentionList(): React.ReactElement | null {
  const { t, i18n } = useTranslation();
  const attention = useAttentionQuery();
  const items = attention.data?.items ?? [];
  if (items.length === 0) return null;

  const title = (item: AttentionItem) =>
    item.kind === 'upcomingGrading' && item.date
      ? t('dashboard.attention.upcomingGrading.title', {
          date: formatIsoDate(item.date, i18n.language),
        })
      : t(`dashboard.attention.${item.kind}.title`);

  return (
    <section aria-labelledby="attention-heading" className="flex flex-col gap-4">
      <div className="flex items-baseline gap-3">
        <h2 id="attention-heading" className="m-0 text-xl font-extrabold text-primary">
          {t('dashboard.attention.title')}
        </h2>
        <span className="rounded-full bg-secondary px-2.5 py-0.5 font-label text-xs font-bold text-[#241a00]">
          {t('dashboard.attention.count', { count: items.length })}
        </span>
      </div>
      <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => (
          <li key={item.kind} data-testid={`attention-${item.kind}`}>
            <Link
              to={item.href}
              className="flex h-full items-start gap-4 rounded-lg bg-surface-container-lowest p-5 text-on-surface no-underline shadow-sm hover:bg-surface-container-low"
            >
              <span
                aria-hidden
                className="flex size-11 flex-none items-center justify-center rounded-lg bg-tertiary-container font-label text-lg font-bold text-primary-container"
              >
                {item.count}
              </span>
              <span className="flex min-w-0 flex-col gap-1">
                <span className="text-base font-semibold">{title(item)}</span>
                <span className="text-sm text-on-surface-variant">
                  {t(`dashboard.attention.${item.kind}.detail`, { count: item.count })}
                </span>
                <span className="mt-1 text-sm font-semibold text-primary underline">
                  {t(`dashboard.attention.${item.kind}.action`)} →
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div id="join-requests" className="scroll-mt-20">
        <JoinRequestsReview />
      </div>
    </section>
  );
}
