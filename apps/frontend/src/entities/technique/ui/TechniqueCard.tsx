import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  classificationName,
  nameLangOf,
  techniqueClassifications,
  techniqueName,
} from '../lib/name.js';

import type { Technique } from '@repo/contracts/techniques';

import { cn } from '@/shared/lib/utils';

export interface TechniqueViewProps {
  technique: Technique;
  /** Buttons for the technique: in the card's foot, or at the row's end. */
  actions?: React.ReactNode;
  className?: string;
}

function KihonBadge(): React.ReactElement {
  const { t } = useTranslation();
  return (
    <span className="shrink-0 rounded-md bg-secondary px-2 py-0.5 font-label text-[11px] font-semibold tracking-[0.06em] text-on-secondary uppercase">
      {t('techniques.form.isKihon')}
    </span>
  );
}

function ClassificationChips({ technique }: { technique: Technique }): React.ReactElement {
  const { i18n } = useTranslation();
  const lang = nameLangOf(i18n.resolvedLanguage ?? i18n.language);
  return (
    <>
      {techniqueClassifications(technique).map((c) => (
        <span
          key={c.id}
          className="rounded-md bg-surface-container px-2 py-0.5 text-xs text-on-tertiary-container"
        >
          {classificationName(c, lang)}
        </span>
      ))}
    </>
  );
}

/** The romaji name, with the Japanese and the name in the user's language where they differ. */
function useNames(technique: Technique) {
  const { i18n } = useTranslation();
  const local = techniqueName(technique, nameLangOf(i18n.resolvedLanguage ?? i18n.language));
  return {
    romaji: technique.nameRomaji || local,
    ja: technique.nameJa || null,
    local: local !== technique.nameRomaji ? local : null,
  };
}

/**
 * A technique as a card in a grid: its names, Kihon mark and classifications,
 * with the page's buttons for it in the foot.
 */
export function TechniqueCard({
  technique,
  actions,
  className,
}: TechniqueViewProps): React.ReactElement {
  const names = useNames(technique);
  return (
    <li
      className={cn(
        'flex flex-col gap-2.5 rounded-xl bg-surface-container-lowest p-4 pb-2 shadow-sm',
        className,
      )}
      data-testid="technique-card"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="m-0 text-base leading-snug font-bold">{names.romaji}</h3>
          {names.ja ? (
            <p lang="ja" className="m-0 mt-0.5 text-sm text-on-surface-variant">
              {names.ja}
            </p>
          ) : null}
        </div>
        {technique.isKihon ? <KihonBadge /> : null}
      </div>
      {names.local ? <p className="m-0 text-sm text-on-surface-variant">{names.local}</p> : null}
      <div className="flex flex-wrap gap-1.5">
        <ClassificationChips technique={technique} />
      </div>
      {actions ? (
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-surface-container-low pt-1.5">
          {actions}
        </div>
      ) : null}
    </li>
  );
}

/** A technique as a row in a list: the same content as the card, on one line where it fits. */
export function TechniqueRow({
  technique,
  actions,
  className,
}: TechniqueViewProps): React.ReactElement {
  const names = useNames(technique);
  return (
    <li
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-surface-container-lowest py-1.5 pr-2 pl-4 md:grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.3fr)_minmax(0,1.4fr)_auto]',
        className,
      )}
      data-testid="technique-row"
    >
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">
        <span className="font-bold">{names.romaji}</span>
        {names.ja ? (
          <span lang="ja" className="text-sm text-on-surface-variant">
            {names.ja}
          </span>
        ) : null}
      </div>
      <span className="min-w-0 text-sm text-on-surface-variant">{names.local}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {technique.isKihon ? <KihonBadge /> : null}
        <ClassificationChips technique={technique} />
      </div>
      {actions ? <div className="ml-auto flex items-center gap-1">{actions}</div> : null}
    </li>
  );
}
