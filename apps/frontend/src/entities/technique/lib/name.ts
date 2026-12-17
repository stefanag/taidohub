import type { ClassificationCategory } from '@repo/contracts/classification-category';
import type { Technique } from '@repo/contracts/techniques';

/** The interface languages names are kept in. */
export type NameLang = 'sv' | 'en' | 'fi';

/** The two-letter interface language, as one names are kept in (English otherwise). */
export function nameLangOf(language: string | undefined): NameLang {
  const lang = (language ?? 'en').slice(0, 2);
  return lang === 'sv' || lang === 'fi' ? lang : 'en';
}

/** A technique's name in the language, else English, else romaji, else Japanese. */
export function techniqueName(t: Technique, lang: NameLang): string {
  const byLang = { sv: t.nameSv, en: t.nameEn, fi: t.nameFi };
  return byLang[lang] || t.nameEn || t.nameRomaji || t.nameJa;
}

/** A classification's name in the language, else English, else its code. */
export function classificationName(c: ClassificationCategory, lang: NameLang): string {
  const byLang = { sv: c.nameSv, en: c.nameEn, fi: c.nameFi };
  return byLang[lang] || c.nameEn || c.code;
}

/** A technique's classifications in the order type, sotai, attack. */
export function techniqueClassifications(t: Technique): ClassificationCategory[] {
  const { technique_type, sotai_category, attack_type } = t.classificationsByRoot;
  return [...technique_type, ...sotai_category, ...attack_type];
}
