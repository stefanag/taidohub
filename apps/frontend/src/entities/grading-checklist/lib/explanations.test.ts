import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { CHECKLIST_SECTIONS, type ChecklistSectionKey } from '@repo/contracts/grading-checklists';
import { describe, expect, it } from 'vitest';

import { loadSectionExplanations, pickText, textLanguage } from './explanations.js';

const PUBLIC = join(__dirname, '../../../../public/checklists');

describe('pickText', () => {
  it('picks the reader’s language and falls back to English', () => {
    expect(pickText({ en: 'Look', sv: 'Blick' }, 'sv-SE')).toEqual({
      value: 'Blick',
      fallback: false,
    });
    expect(pickText({ en: 'Look' }, 'fi')).toEqual({ value: 'Look', fallback: true });
    expect(pickText({ en: 'Look' }, 'en')).toEqual({ value: 'Look', fallback: false });
    expect(textLanguage('de')).toBe('en');
  });
});

describe('explanations', () => {
  for (const [key, section] of Object.entries(CHECKLIST_SECTIONS)) {
    it(`explain every check point of ${key}, with images that exist`, async () => {
      const data = await loadSectionExplanations(key as ChecklistSectionKey);
      expect(data.section).toBe(key);
      const keys = section.items.flatMap((i) => i.checkpoints.map((c) => c.key));
      expect(Object.keys(data.checkpoints).sort()).toEqual([...keys].sort());
      for (const k of keys) {
        const e = data.checkpoints[k]!;
        expect(e.text.en.length).toBeGreaterThan(20);
        for (const image of e.images) {
          expect(existsSync(join(PUBLIC, `${image.id}.webp`)), image.id).toBe(true);
          expect(['good', 'fault', null]).toContain(image.verdict);
        }
      }
      for (const itemKey of Object.keys(data.items)) {
        expect(section.items.map((i) => i.key)).toContain(itemKey);
      }
    });
  }
});
