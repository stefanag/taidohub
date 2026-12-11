import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { availableTours, NO_ROLES, TOURS, tourSteps } from './tours.js';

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
  it('have a name, an offer and texts for every step in English, Swedish and Finnish', () => {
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
        // Its name in the user menu, and (role tours) its offer.
        expect(messages.tour?.names?.[tour.id], `${lang} tour.names.${tour.id}`).toBeTruthy();
        if (tour.audience) {
          const offer = messages.tour?.offer?.[tour.id];
          expect(offer?.title, `${lang} tour.offer.${tour.id}.title`).toBeTruthy();
          expect(offer?.description, `${lang} tour.offer.${tour.id}.description`).toBeTruthy();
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

describe('which tours and steps a user gets', () => {
  const allOn = { 'grading-events': true, help: true };
  const allOff = { 'grading-events': false, help: false };

  it('gives everyone getting started, and role tours only to those roles', () => {
    expect(availableTours(NO_ROLES, allOn)).toEqual(['getting-started']);
    expect(availableTours({ ...NO_ROLES, isInstructor: true }, allOn)).toEqual([
      'getting-started',
      'teaching',
    ]);
    expect(availableTours({ ...NO_ROLES, isClubAdmin: true }, allOn)).toEqual([
      'getting-started',
      'club',
    ]);
    expect(availableTours({ ...NO_ROLES, isFederationAdmin: true }, allOn)).toEqual([
      'getting-started',
      'federation',
    ]);
    // Sysadmins see the federation group in the sidebar too.
    expect(availableTours({ ...NO_ROLES, isSysadmin: true }, allOn)).toEqual([
      'getting-started',
      'federation',
      'system',
    ]);
  });

  it('leaves out a role tour with no page left for the user', () => {
    // An examiner's only teaching page is My conditions, which needs gradings.
    const examiner = { ...NO_ROLES, isExaminer: true };
    expect(availableTours(examiner, allOn)).toContain('teaching');
    expect(availableTours(examiner, allOff)).not.toContain('teaching');
  });

  it('drops steps for roles the user lacks and features that are off', () => {
    const examiner = { ...NO_ROLES, isExaminer: true };
    expect(tourSteps(TOURS.teaching, examiner, allOn).map((s) => s.id)).toEqual([
      'welcome',
      'menu',
      'conditions',
      'done',
    ]);
    const sysadmin = { ...NO_ROLES, isSysadmin: true };
    expect(tourSteps(TOURS.federation, sysadmin, allOff).map((s) => s.id)).toEqual([
      'welcome',
      'menu',
      'requirements',
      'legal',
      'done',
    ]);
  });
});
