import { describe, expect, it } from 'vitest';

import {
  CHECKLIST_FORMS,
  CHECKLIST_SECTIONS,
  checklistForm,
  findCheckpoint,
  GradingThresholdsSchema,
  scoreChecklist,
  STF_GRADING_THRESHOLDS,
  suggestGradingResult,
} from '../grading-checklists.js';

const tai = checklistForm('tai_in')!;
const mei = checklistForm('mei')!;

describe('checklist forms', () => {
  it('share sections I–III and differ only in the last one', () => {
    expect(CHECKLIST_FORMS.map((f) => checklistForm(f)!.sections.map((s) => s.key))).toEqual([
      ['kiso', 'kihon', 'hokei', 'sotai'],
      ['kiso', 'kihon', 'hokei', 'seiho'],
      ['kiso', 'kihon', 'hokei', 'taiki'],
    ]);
  });

  it('give every item five check points, except the ten breathing points', () => {
    for (const section of Object.values(CHECKLIST_SECTIONS)) {
      for (const item of section.items) {
        expect(item.checkpoints).toHaveLength(section.key === 'taiki' ? 10 : 5);
      }
    }
  });

  it('use unique, well-formed keys and a label in every language', () => {
    const keys = new Set<string>();
    for (const section of Object.values(CHECKLIST_SECTIONS)) {
      for (const item of section.items) {
        expect(item.key.startsWith(`${section.key}.`)).toBe(true);
        for (const cp of item.checkpoints) {
          expect(cp.key).toMatch(/^[a-z]+\.[a-z_]+\.[a-z_]+$/);
          expect(cp.key.startsWith(`${item.key}.`)).toBe(true);
          expect(keys.has(cp.key)).toBe(false);
          keys.add(cp.key);
          for (const text of [cp.label, item.label, section.label]) {
            expect(text.en && text.sv && text.fi).toBeTruthy();
          }
        }
      }
    }
    expect(keys.size).toBe(20 + 35 + 25 + 20 + 20 + 10);
  });

  it('is undefined for an unknown version', () => {
    expect(checklistForm('sei', 'nope')).toBeUndefined();
  });

  it('finds a check point with its section and item', () => {
    const found = findCheckpoint(tai, 'kiso.rei.shui');
    expect(found?.section.key).toBe('kiso');
    expect(found?.item.key).toBe('kiso.rei');
    expect(findCheckpoint(tai, 'taiki.kyuho.rikaido')).toBeUndefined();
  });
});

describe('scoreChecklist', () => {
  it('takes 1 point per fault', () => {
    const score = scoreChecklist(tai, {
      'kiso.rei.shui': 1,
      'kihon.keri.bui': 1,
      'sotai.iso.hoko': 2,
    });
    expect(score).toEqual({
      technical: 97,
      faults: 3,
      bySection: { kiso: 1, kihon: 1, hokei: 0, sotai: 1 },
    });
  });

  it('ignores keys that are not on the form', () => {
    expect(scoreChecklist(tai, { 'taiki.kyuho.muki_yutai': 2, unknown: 1 })).toMatchObject({
      technical: 100,
      faults: 0,
    });
  });

  it('takes 1–2 points per breathing method, at most 20 for the section', () => {
    const marks = Object.fromEntries(mei.sections[3]!.items[0]!.checkpoints.map((c) => [c.key, 2]));
    expect(
      scoreChecklist(mei, { 'taiki.kyuho.muki_yutai': 2, 'taiki.kyuho.rikaido': 1 }).technical,
    ).toBe(97);
    expect(scoreChecklist(mei, { 'taiki.kyuho.muki_yutai': 5 }).technical).toBe(98);
    expect(scoreChecklist(mei, { ...marks, 'kiso.rei.shui': 1 })).toMatchObject({
      technical: 79,
      faults: 11,
      bySection: { taiki: 20, kiso: 1 },
    });
  });

  it('never goes below 0', () => {
    const all = Object.fromEntries(
      tai.sections.flatMap((s) => s.items.flatMap((i) => i.checkpoints.map((c) => [c.key, 1]))),
    );
    expect(scoreChecklist(tai, all)).toMatchObject({ technical: 0, faults: 100 });
  });
});

describe('suggestGradingResult', () => {
  it('follows the STF thresholds', () => {
    expect(suggestGradingResult(80, STF_GRADING_THRESHOLDS, true)).toBe('fail');
    expect(suggestGradingResult(81, STF_GRADING_THRESHOLDS, true)).toBe('pass');
    expect(suggestGradingResult(90, STF_GRADING_THRESHOLDS, true)).toBe('pass');
    expect(suggestGradingResult(91, STF_GRADING_THRESHOLDS, true)).toBe('double');
    expect(suggestGradingResult(91, STF_GRADING_THRESHOLDS, false)).toBe('pass');
  });

  it('suggests a conditional pass when the federation has a band for it', () => {
    const t = { ...STF_GRADING_THRESHOLDS, conditionalFrom: 75 };
    expect(suggestGradingResult(74, t, true)).toBe('fail');
    expect(suggestGradingResult(75, t, true)).toBe('conditional');
    expect(suggestGradingResult(81, t, true)).toBe('pass');
  });

  it('never suggests two steps without a threshold for it', () => {
    expect(suggestGradingResult(100, { ...STF_GRADING_THRESHOLDS, doubleFrom: null }, true)).toBe(
      'pass',
    );
  });
});

describe('GradingThresholdsSchema', () => {
  it('accepts the STF thresholds and rejects unordered ones', () => {
    expect(GradingThresholdsSchema.safeParse(STF_GRADING_THRESHOLDS).success).toBe(true);
    expect(
      GradingThresholdsSchema.safeParse({ ...STF_GRADING_THRESHOLDS, conditionalFrom: 81 }).success,
    ).toBe(false);
    expect(
      GradingThresholdsSchema.safeParse({ ...STF_GRADING_THRESHOLDS, doubleFrom: 81 }).success,
    ).toBe(false);
  });
});
