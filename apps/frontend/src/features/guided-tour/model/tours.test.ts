import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { TOURS } from './tours.js';

const SRC = join(__dirname, '..', '..', '..');
const LOCALES = ['en', 'sv', 'fi'] as const;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('the tours', () => {
  it('have a title and a text for every step in English, Swedish and Finnish', () => {
    for (const lang of LOCALES) {
      const messages = JSON.parse(
        readFileSync(join(SRC, 'i18n', 'locales', `${lang}.json`), 'utf8'),
      );
      for (const tour of Object.values(TOURS)) {
        for (const step of tour.steps) {
          const texts = messages.tour?.[tour.id]?.[step.id];
          expect(texts?.title, `${lang} ${tour.id}.${step.id}.title`).toBeTruthy();
          expect(texts?.body, `${lang} ${tour.id}.${step.id}.body`).toBeTruthy();
        }
      }
    }
  });

  it('point only at anchors that exist in the app', () => {
    const source = sourceFiles(SRC)
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n');
    for (const tour of Object.values(TOURS)) {
      for (const step of tour.steps) {
        if (!step.anchor) continue;
        // A literal data-tour="x", or the sidebar's data-tour={`nav-${group.key}`}.
        const literal = source.includes(`data-tour="${step.anchor}"`);
        const sidebarGroup =
          step.anchor.startsWith('nav-') && source.includes('data-tour={`nav-${');
        expect(literal || sidebarGroup, step.anchor).toBe(true);
      }
    }
  });

  it('start and end with a card, and have unique step ids', () => {
    for (const tour of Object.values(TOURS)) {
      expect(tour.steps.at(0)?.anchor, tour.id).toBeUndefined();
      expect(tour.steps.at(-1)?.anchor, tour.id).toBeUndefined();
      const ids = tour.steps.map((s) => s.id);
      expect(new Set(ids).size, tour.id).toBe(ids.length);
    }
  });
});
