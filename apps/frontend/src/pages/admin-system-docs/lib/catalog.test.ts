import { describe, expect, it } from 'vitest';

import {
  buildCatalog,
  catalog,
  DEFAULT_DOC,
  entryFor,
  hasDocument,
  HISTORY_SECTIONS,
  INFO_MODEL_DOC,
  loadDiagramSource,
  loadDocument,
  sectionOf,
} from './catalog.js';

describe('the system documentation catalogue', () => {
  it('groups documents into sections by where they live', () => {
    expect(sectionOf('README.md')).toBe('overview');
    expect(sectionOf('DESIGN.md')).toBe('overview');
    expect(sectionOf(INFO_MODEL_DOC)).toBe('informationModel');
    expect(sectionOf('deploy/hetzner/README.md')).toBe('operations');
    expect(sectionOf('docs/local-database.md')).toBe('architecture');
    expect(sectionOf('docs/superpowers/specs/2026-06-07-labels-design.md')).toBe('specs');
    expect(sectionOf('docs/superpowers/plans/2026-06-07-labels.md')).toBe('plans');
    expect(sectionOf('docs/history/architecture-review.md')).toBe('history');
    expect(sectionOf('docs/architecture.md')).toBe('architecture');
  });

  it('names the main documents and the rest after their file names, keeping the date apart', () => {
    expect(entryFor('DESIGN.md')).toEqual({ path: 'DESIGN.md', label: 'Design system' });
    expect(entryFor('docs/local-database.md')).toEqual({
      path: 'docs/local-database.md',
      label: 'Local database',
    });
    expect(entryFor('docs/superpowers/specs/2026-06-07-labels-design.md')).toEqual({
      path: 'docs/superpowers/specs/2026-06-07-labels-design.md',
      label: 'Labels design',
      date: '2026-06-07',
    });
  });

  it('orders sections for reading: the architecture first in its section, dated documents newest first', () => {
    const sections = buildCatalog([
      'docs/superpowers/plans/2026-05-01-a.md',
      'docs/superpowers/plans/2026-06-01-b.md',
      'docs/history/architecture-review.md',
      'docs/admin-page-pattern.md',
      'docs/architecture.md',
      'README.md',
      'deploy/hetzner/README.md',
      INFO_MODEL_DOC,
    ]);
    expect(sections.map((s) => s.id)).toEqual([
      'overview',
      'architecture',
      'informationModel',
      'operations',
      'history',
      'plans',
    ]);
    expect(sections[1]!.docs.map((d) => d.label)).toEqual(['Architecture', 'Admin page pattern']);
    expect(sections[5]!.docs.map((d) => d.label)).toEqual(['B', 'A']);
    expect([...HISTORY_SECTIONS]).toEqual(['history', 'specs', 'plans']);
  });

  it('bundles the repository documents and the generated information model', async () => {
    expect(hasDocument(DEFAULT_DOC)).toBe(true);
    expect(hasDocument('DESIGN.md')).toBe(true);
    expect(hasDocument('deploy/hetzner/PROMOTE-STAGING-TO-PRODUCTION.md')).toBe(true);
    expect(hasDocument(INFO_MODEL_DOC)).toBe(true);
    expect(hasDocument('docs/architecture.md')).toBe(true);
    expect(hasDocument('docs/history/architecture-review.md')).toBe(true);
    expect(hasDocument('CLAUDE.md')).toBe(false);
    expect(catalog.map((s) => s.id)).toEqual([
      'overview',
      'architecture',
      'informationModel',
      'operations',
      'history',
      'specs',
      'plans',
    ]);
    expect(await loadDocument(INFO_MODEL_DOC)).toMatch(/^# Information model/);
    expect(await loadDiagramSource('docs/information-model/overview.svg')).toMatch(
      /^@startuml overview/,
    );
    await expect(loadDocument('docs/nope.md')).rejects.toThrow();
  });
});
