import { useQuery } from '@tanstack/react-query';

import type { ChecklistSectionKey, ChecklistText } from '@repo/contracts/grading-checklists';

/** A text in some of the app's languages; English is always there. */
export type PartialText = Partial<ChecklistText> & { en: string };

export interface ExplanationImage {
  /** The file name under /checklists/, without `.webp`. */
  id: string;
  kind: 'photo' | 'figure';
  /** The photo's or figure's number in the Hon'in book. */
  number: number;
  /** Whether the book shows it as done well, as a fault, or neither. */
  verdict: 'good' | 'fault' | null;
  width: number;
  height: number;
  caption?: PartialText;
}

export interface CheckpointExplanation {
  text: PartialText;
  images: ExplanationImage[];
}

/**
 * One section's explanations from the Hon'in "Explanation of the Grading
 * Checklist", keyed by check-point key (and item key, for an item's
 * introduction). `reviewed` says, per language, whether the translation has
 * been approved; an unreviewed one is shown with a note.
 */
export interface SectionExplanations {
  section: ChecklistSectionKey;
  reviewed: Record<keyof ChecklistText, boolean>;
  items: Record<string, { text: PartialText }>;
  checkpoints: Record<string, CheckpointExplanation>;
}

const LOADERS: Record<ChecklistSectionKey, () => Promise<{ default: unknown }>> = {
  kiso: () => import('../explanations/kiso.json'),
  kihon: () => import('../explanations/kihon.json'),
  hokei: () => import('../explanations/hokei.json'),
  sotai: () => import('../explanations/sotai.json'),
  seiho: () => import('../explanations/seiho.json'),
  taiki: () => import('../explanations/taiki.json'),
};

/** Load one section's explanations; each section is its own chunk. */
export async function loadSectionExplanations(
  section: ChecklistSectionKey,
): Promise<SectionExplanations> {
  const mod = await LOADERS[section]();
  return mod.default as SectionExplanations;
}

/** The explanations of one section, loaded once and kept. */
export function useSectionExplanations(section: ChecklistSectionKey | undefined) {
  return useQuery({
    queryKey: ['grading-checklist-explanations', section],
    queryFn: () => loadSectionExplanations(section!),
    enabled: section !== undefined,
    staleTime: Infinity,
    gcTime: Infinity,
  });
}

/** The URL of an explanation image. */
export function explanationImageUrl(image: ExplanationImage): string {
  return `/checklists/${image.id}.webp`;
}

export type TextLanguage = keyof ChecklistText;

/** The reader's language as one of the checklist languages. */
export function textLanguage(language: string): TextLanguage {
  const lang = language.split('-')[0];
  return lang === 'sv' || lang === 'fi' ? lang : 'en';
}

/**
 * A text in the reader's language. `fallback` is true when the text is not
 * translated yet and English is shown instead.
 */
export function pickText(
  text: PartialText,
  language: string,
): { value: string; fallback: boolean } {
  const lang = textLanguage(language);
  const value = text[lang];
  return value ? { value, fallback: false } : { value: text.en, fallback: lang !== 'en' };
}
