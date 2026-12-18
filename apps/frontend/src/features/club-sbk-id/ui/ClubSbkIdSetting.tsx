import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { SbkIdEditor } from './SbkIdEditor.js';

import type { Organisation } from '@/entities/organisation';

/** Whether an organisation carries an SB&K number: a Swedish club. */
export function hasSbkId(org: Organisation): boolean {
  return org.type === 'club' && org.country === 'SWE';
}

/**
 * For a Swedish club's admins (and sysadmin): the club's number at Svenska
 * Budo & Kampsportsförbundet. Renders nothing for other organisations.
 */
export function ClubSbkIdSetting({
  organisation,
}: {
  organisation: Organisation;
}): React.ReactElement | null {
  const { t } = useTranslation();
  if (!hasSbkId(organisation)) return null;
  const headingId = `sbk-id-${organisation.id}`;
  return (
    <section className="mt-8 space-y-3" aria-labelledby={headingId}>
      <h2 id={headingId} className="text-lg font-semibold tracking-tight">
        {t('sbkId.title')}
      </h2>
      <p className="max-w-2xl text-sm text-on-surface-variant">{t('sbkId.intro')}</p>
      <SbkIdEditor club={organisation} label={t('sbkId.label')} />
    </section>
  );
}
