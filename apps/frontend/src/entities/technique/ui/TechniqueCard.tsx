import * as React from 'react';
import { useTranslation } from 'react-i18next';

import {
  classificationName,
  nameLangOf,
  techniqueClassifications,
  techniqueName,
} from '../lib/name.js';

import type { Technique } from '@repo/contracts/techniques';

import { CatalogueBadge, CatalogueCard, CatalogueRow, type CatalogueEntryProps } from '@/shared/ui';

export interface TechniqueViewProps {
  technique: Technique;
  /** Buttons for the technique: in the card's foot, or at the row's end. */
  actions?: React.ReactNode;
  className?: string;
}

/** The card or row content for a technique, in the user's language. */
function useEntry({ technique, actions, className }: TechniqueViewProps) {
  const { t, i18n } = useTranslation();
  const lang = nameLangOf(i18n.resolvedLanguage ?? i18n.language);
  const local = techniqueName(technique, lang);
  const entry: Omit<CatalogueEntryProps, 'testId'> = {
    romaji: technique.nameRomaji || local,
    ja: technique.nameJa || null,
    local: local !== technique.nameRomaji ? local : null,
    badge: technique.isKihon ? (
      <CatalogueBadge>{t('techniques.form.isKihon')}</CatalogueBadge>
    ) : null,
    chips: techniqueClassifications(technique).map((c) => ({
      id: c.id,
      name: classificationName(c, lang),
    })),
    actions,
    ...(className ? { className } : {}),
  };
  return entry;
}

/** A technique as a card in a grid, with the page's buttons in the foot. */
export function TechniqueCard(props: TechniqueViewProps): React.ReactElement {
  return <CatalogueCard {...useEntry(props)} testId="technique-card" />;
}

/** A technique as a row in a list, with the page's buttons at the end. */
export function TechniqueRow(props: TechniqueViewProps): React.ReactElement {
  return <CatalogueRow {...useEntry(props)} testId="technique-row" />;
}
