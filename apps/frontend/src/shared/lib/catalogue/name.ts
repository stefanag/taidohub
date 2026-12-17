/** The interface languages catalogue names are kept in. */
export type NameLang = 'sv' | 'en' | 'fi';

/** Something named in romaji, Japanese and the three interface languages. */
export interface CatalogueNames {
  nameRomaji: string;
  nameJa: string;
  nameSv: string;
  nameEn: string;
  nameFi: string;
}

/** Something with a name per interface language and a code (a classification). */
export interface LocalisedCode {
  code: string;
  nameSv: string;
  nameEn: string;
  nameFi: string;
}

/** The two-letter interface language, as one names are kept in (English otherwise). */
export function nameLangOf(language: string | undefined): NameLang {
  const lang = (language ?? 'en').slice(0, 2);
  return lang === 'sv' || lang === 'fi' ? lang : 'en';
}

/** A name in the language, else English, else romaji, else Japanese. */
export function localName(item: CatalogueNames, lang: NameLang): string {
  const byLang = { sv: item.nameSv, en: item.nameEn, fi: item.nameFi };
  return byLang[lang] || item.nameEn || item.nameRomaji || item.nameJa;
}

/** A classification's name in the language, else English, else its code. */
export function classificationName(c: LocalisedCode, lang: NameLang): string {
  const byLang = { sv: c.nameSv, en: c.nameEn, fi: c.nameFi };
  return byLang[lang] || c.nameEn || c.code;
}

/**
 * Every searchable name of an entry, lower-cased: romaji, Japanese and the
 * three interface languages.
 */
export function searchableNames(item: CatalogueNames): string[] {
  return [item.nameRomaji, item.nameJa, item.nameSv, item.nameEn, item.nameFi].map((n) =>
    n.toLocaleLowerCase(),
  );
}
