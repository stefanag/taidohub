import {
  CHECKLIST_SECTIONS,
  type ChecklistCheckpoint,
  type ChecklistItem,
  type ChecklistSection,
  type ChecklistSectionKey,
} from './grading-checklist-sections.js';
import { VALIDATION_MESSAGES } from './validation-messages.js';
import { z } from './zod-openapi.js';

/**
 * The three Taido Hon'in grading checklists (-tai/-in, -sei and -mei hokei),
 * how marks on them are scored, and the result a score suggests. The section
 * data lives in grading-checklist-sections.ts. See
 * docs/superpowers/plans/2026-12-10-grading-protocols.md.
 *
 * Checklists are versioned: a protocol stores its form and version and is
 * always read against that version. Old versions stay here; a key is never
 * reused for something else.
 */

export * from './grading-checklist-sections.js';

export const CHECKLIST_FORMS = ['tai_in', 'sei', 'mei'] as const;
export const ChecklistFormSchema = z.enum(CHECKLIST_FORMS).meta({
  id: 'ChecklistForm',
  description:
    'Which grading checklist: -tai/-in hokei (and kyu grades), -sei hokei or -mei hokei.',
  example: 'tai_in',
});
export type ChecklistForm = z.infer<typeof ChecklistFormSchema>;

/** The form a rank uses when nothing else is set. */
export const DEFAULT_CHECKLIST_FORM: ChecklistForm = 'tai_in';

export interface ChecklistFormVersion {
  form: ChecklistForm;
  version: string;
  sections: ChecklistSection[];
}

const BASE: ChecklistSectionKey[] = ['kiso', 'kihon', 'hokei'];
const LAST: Record<ChecklistForm, ChecklistSectionKey> = {
  tai_in: 'sotai',
  sei: 'seiho',
  mei: 'taiki',
};

/** Every version of every form, keyed `form` → `version`. */
export const CHECKLIST_VERSIONS: Record<ChecklistForm, Record<string, ChecklistFormVersion>> = {
  tai_in: {},
  sei: {},
  mei: {},
};
for (const form of CHECKLIST_FORMS) {
  CHECKLIST_VERSIONS[form]['honin-2024.1'] = {
    form,
    version: 'honin-2024.1',
    sections: [...BASE, LAST[form]].map((k) => CHECKLIST_SECTIONS[k]),
  };
}

/** The version new protocols use. */
export const CURRENT_CHECKLIST_VERSION = 'honin-2024.1';

/** A form at a version, or the current version. Undefined for an unknown version. */
export function checklistForm(
  form: ChecklistForm,
  version: string = CURRENT_CHECKLIST_VERSION,
): ChecklistFormVersion | undefined {
  return CHECKLIST_VERSIONS[form][version];
}

export interface LocatedCheckpoint {
  section: ChecklistSection;
  item: ChecklistItem;
  checkpoint: ChecklistCheckpoint;
}

/** Find a check point by key on a form, with its section and item. */
export function findCheckpoint(
  form: ChecklistFormVersion,
  key: string,
): LocatedCheckpoint | undefined {
  for (const section of form.sections) {
    for (const item of section.items) {
      const checkpoint = item.checkpoints.find((c) => c.key === key);
      if (checkpoint) return { section, item, checkpoint };
    }
  }
  return undefined;
}

/** Marked check points: key → points (1, or up to the section's max when graded). */
export type ChecklistMarks = Record<string, number>;

export interface ChecklistScore {
  /** 100 minus the points taken, never below 0. */
  technical: number;
  /** How many check points are marked. */
  faults: number;
  /** Points taken per section key. */
  bySection: Record<string, number>;
}

/**
 * Score a form's marks. Keys not on the form are ignored (the caller
 * validates them). A `fault` mark takes 1 point whatever its value; a
 * `graded` mark takes 1 to `max` points, and its section at most
 * `sectionCap`.
 */
export function scoreChecklist(form: ChecklistFormVersion, marks: ChecklistMarks): ChecklistScore {
  let taken = 0;
  let faults = 0;
  const bySection: Record<string, number> = {};
  for (const section of form.sections) {
    let points = 0;
    for (const item of section.items) {
      for (const { key } of item.checkpoints) {
        const value = marks[key];
        if (!value || value < 1) continue;
        faults += 1;
        points +=
          section.scoring.kind === 'graded' ? Math.min(Math.floor(value), section.scoring.max) : 1;
      }
    }
    if (section.scoring.kind === 'graded') points = Math.min(points, section.scoring.sectionCap);
    bySection[section.key] = points;
    taken += points;
  }
  return { technical: Math.max(0, 100 - taken), faults, bySection };
}

/**
 * Where a score lands. A federation sets these (null on the federation
 * means the STF defaults below). Both bounds are inclusive lower bounds:
 * a score of `passFrom` or more passes.
 */
export const GradingThresholdsSchema = z
  .object({
    conditionalFrom: z.int().min(0).max(100).nullable(),
    passFrom: z.int().min(0).max(100),
    doubleFrom: z.int().min(0).max(100).nullable(),
    doubleKyuOnly: z.boolean(),
  })
  .refine((v) => v.conditionalFrom === null || v.conditionalFrom < v.passFrom, {
    message: VALIDATION_MESSAGES.thresholdConditionalOrder,
    path: ['conditionalFrom'],
  })
  .refine((v) => v.doubleFrom === null || v.doubleFrom > v.passFrom, {
    message: VALIDATION_MESSAGES.thresholdDoubleOrder,
    path: ['doubleFrom'],
  })
  .meta({
    id: 'GradingThresholds',
    description:
      'Score thresholds for the suggested grading result: a conditional pass from conditionalFrom (null: none), a pass from passFrom, two steps from doubleFrom (null: never), only for kyu grades when doubleKyuOnly.',
    example: { conditionalFrom: null, passFrom: 81, doubleFrom: 91, doubleKyuOnly: true },
  });
export type GradingThresholds = z.infer<typeof GradingThresholdsSchema>;

/** Svenska Taidoförbundet's thresholds (STF dan/kyu rules §5.2, set by Taido Hon'in). */
export const STF_GRADING_THRESHOLDS: GradingThresholds = {
  conditionalFrom: null,
  passFrom: 81,
  doubleFrom: 91,
  doubleKyuOnly: true,
};

export type SuggestedGradingResult = 'fail' | 'conditional' | 'pass' | 'double';

/**
 * The result a score suggests. `doubleAllowed` says whether the grading can
 * grant two steps at all (the caller knows the rank: the next-but-one rank
 * exists, is the same colour and, with `doubleKyuOnly`, is a kyu grade).
 * The examiner always decides the result; this is only a suggestion.
 */
export function suggestGradingResult(
  score: number,
  thresholds: GradingThresholds,
  doubleAllowed: boolean,
): SuggestedGradingResult {
  if (score >= thresholds.passFrom) {
    return doubleAllowed && thresholds.doubleFrom !== null && score >= thresholds.doubleFrom
      ? 'double'
      : 'pass';
  }
  if (thresholds.conditionalFrom !== null && score >= thresholds.conditionalFrom)
    return 'conditional';
  return 'fail';
}
