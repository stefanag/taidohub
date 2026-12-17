import type { ClassificationCategory } from '@repo/contracts/classification-category';
import type { Technique } from '@repo/contracts/techniques';

let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

/** A classification under a root, named after its code. */
export function category(
  rootCode: ClassificationCategory['rootCode'],
  code: string,
): ClassificationCategory {
  return {
    id: id(),
    parentId: null,
    rootCode,
    code,
    nameEn: code[0]!.toUpperCase() + code.slice(1),
    nameSv: '',
    nameFi: '',
    nameJa: '',
    sortOrder: 0,
    isActive: true,
  } as ClassificationCategory;
}

/** A technique with the given classification codes per root. */
export function technique(
  nameRomaji: string,
  codes: { type?: string[]; sotai?: string[]; attack?: string[] } = {},
  extra: Partial<Technique> = {},
): Technique {
  const byRoot = {
    technique_type: (codes.type ?? []).map((c) => category('technique_type', c)),
    sotai_category: (codes.sotai ?? []).map((c) => category('sotai_category', c)),
    attack_type: (codes.attack ?? []).map((c) => category('attack_type', c)),
  };
  return {
    id: id(),
    createdByOrganisationId: null,
    isKihon: false,
    isActive: true,
    sortOrder: 0,
    minRankId: null,
    nameJa: '',
    nameRomaji,
    nameSv: '',
    nameEn: '',
    nameFi: '',
    descriptionSv: '',
    descriptionEn: '',
    descriptionFi: '',
    classificationsByRoot: byRoot,
    classifications: [...byRoot.technique_type, ...byRoot.sotai_category, ...byRoot.attack_type],
    createdAt: '2026-06-10T00:00:00.000Z',
    updatedAt: '2026-06-10T00:00:00.000Z',
    ...extra,
  } as Technique;
}
