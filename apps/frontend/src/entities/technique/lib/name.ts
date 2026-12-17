import type { ClassificationCategory } from '@repo/contracts/classification-category';
import type { Technique } from '@repo/contracts/techniques';

import { localName, type NameLang } from '@/shared/lib/catalogue';

export { classificationName, nameLangOf, type NameLang } from '@/shared/lib/catalogue';

/** A technique's name in the language, else English, else romaji, else Japanese. */
export function techniqueName(t: Technique, lang: NameLang): string {
  return localName(t, lang);
}

/** A technique's classifications in the order type, sotai, attack. */
export function techniqueClassifications(t: Technique): ClassificationCategory[] {
  const { technique_type, sotai_category, attack_type } = t.classificationsByRoot;
  return [...technique_type, ...sotai_category, ...attack_type];
}
