import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { hasSbkId } from './ClubSbkIdSetting.js';
import { SbkIdEditor } from './SbkIdEditor.js';

import { displayName, useClubsBelowQuery, type Organisation } from '@/entities/organisation';

/**
 * For a federation's admins: the SB&K number of every Swedish club below
 * the federation, each editable in place. Renders nothing for a club, or
 * when the federation has no Swedish clubs.
 */
export function FederationClubsSbkIds({
  federation,
}: {
  federation: Organisation;
}): React.ReactElement | null {
  const { t, i18n } = useTranslation();
  const isFederation = federation.type !== 'club';
  const clubs = useClubsBelowQuery(federation.id, { enabled: isFederation });
  if (!isFederation) return null;
  const swedish = (clubs.data?.data ?? []).filter(hasSbkId);
  if (clubs.isSuccess && swedish.length === 0) return null;

  const headingId = `federation-sbk-ids-${federation.id}`;
  return (
    <section className="mt-8 space-y-3" aria-labelledby={headingId}>
      <h2 id={headingId} className="text-lg font-semibold tracking-tight">
        {t('sbkId.federationTitle')}
      </h2>
      <p className="max-w-2xl text-sm text-on-surface-variant">{t('sbkId.federationIntro')}</p>
      {clubs.isPending ? (
        <p className="text-sm text-on-surface-variant">{t('common.loading')}</p>
      ) : clubs.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {t('common.unknownError')}
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {swedish.map((club) => (
            <li
              key={club.id}
              className="rounded-lg bg-surface-container-lowest px-4 py-3"
              data-testid="federation-club-sbk-id"
            >
              <SbkIdEditor
                club={club}
                label={t('sbkId.labelFor', { club: displayName(club, i18n.language) })}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
