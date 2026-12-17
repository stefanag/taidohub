import * as React from 'react';
import { useTranslation } from 'react-i18next';

import type { Pattern } from '@repo/contracts/patterns';

import { classificationName, localName, nameLangOf } from '@/shared/lib/catalogue';
import { CatalogueCard, CatalogueRow, type CatalogueEntryProps } from '@/shared/ui';

export interface PatternViewProps {
  pattern: Pattern;
  /** Buttons for the pattern: in the card's foot, or at the row's end. */
  actions?: React.ReactNode;
  className?: string;
}

/** The card or row content for a pattern, in the user's language. */
function useEntry({ pattern, actions, className }: PatternViewProps) {
  const { i18n } = useTranslation();
  const lang = nameLangOf(i18n.resolvedLanguage ?? i18n.language);
  const local = localName(pattern, lang);
  const { pattern_type, hokei_subtype } = pattern.classificationsByRoot;
  const entry: Omit<CatalogueEntryProps, 'testId'> = {
    romaji: pattern.nameRomaji || local,
    ja: pattern.nameJa || null,
    local: local !== pattern.nameRomaji ? local : null,
    chips: [...pattern_type, ...hokei_subtype].map((c) => ({
      id: c.id,
      name: classificationName(c, lang),
    })),
    actions,
    ...(className ? { className } : {}),
  };
  return entry;
}

/** A pattern (hokei or sequence) as a card in a grid, with the page's buttons in the foot. */
export function PatternCard(props: PatternViewProps): React.ReactElement {
  return <CatalogueCard {...useEntry(props)} testId="pattern-card" />;
}

/** A pattern as a row in a list, with the page's buttons at the end. */
export function PatternRow(props: PatternViewProps): React.ReactElement {
  return <CatalogueRow {...useEntry(props)} testId="pattern-row" />;
}
