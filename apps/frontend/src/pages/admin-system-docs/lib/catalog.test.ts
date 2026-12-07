import { describe, expect, it } from 'vitest';

import {
  buildCatalog,
  catalog,
  DEFAULT_DOC,
  entryFor,
  hasDocument,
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

  it('orders sections for reading, dated documents newest first', () => {
    const sections = buildCatalog([
      'docs/superpowers/plans/2026-05-01-a.md',
      'docs/superpowers/plans/2026-06-01-b.md',
      'README.md',
      'deploy/hetzner/README.md',
      INFO_MODEL_DOC,
    ]);
    expect(sections.map((s) => s.id)).toEqual([
      'overview',
      'informationModel',
      'operations',
      'plans',
    ]);
    expect(sections[3]!.docs.map((d) => d.label)).toEqual(['B', 'A']);
  });

  it('bundles the repository documents and the generated information model', async () => {
    expect(hasDocument(DEFAULT_DOC)).toBe(true);
    expect(hasDocument('DESIGN.md')).toBe(true);
    expect(hasDocument('deploy/hetzner/PROMOTE-STAGING-TO-PRODUCTION.md')).toBe(true);
    expect(hasDocument(INFO_MODEL_DOC)).toBe(true);
    expect(hasDocument('CLAUDE.md')).toBe(false);
    expect(catalog.map((s) => s.id)).toEqual([
      'overview',
      'informationModel',
      'operations',
      'architecture',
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
