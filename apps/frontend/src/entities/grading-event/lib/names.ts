import type { LocalisedNames } from '@repo/contracts/grading-events';

/** The name in the reader's language, falling back to English. */
export function localName(names: LocalisedNames, language: string): string {
  const lang = language.split('-')[0];
  const value = lang === 'sv' ? names.nameSv : lang === 'fi' ? names.nameFi : names.nameEn;
  return value || names.nameEn;
}
