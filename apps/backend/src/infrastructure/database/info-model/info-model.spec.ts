import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';

import { sql } from 'drizzle-orm';
import { pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import { INFO_MODEL_AREAS, type InfoModelArea } from './areas.js';
import {
  areaPuml,
  buildInfoModel,
  checkAreas,
  describeTables,
  overviewPuml,
  readmeMarkdown,
} from './info-model.js';

const owner = pgTable('owner', {
  id: uuid('id').primaryKey(),
  email: text('email').notNull().unique(),
});

const pet = pgTable(
  'pet',
  {
    id: uuid('id').primaryKey(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => owner.id),
    sitterId: uuid('sitter_id').references(() => owner.id),
    status: text('status').notNull(),
  },
  (t) => ({
    // Partial: unique among pending rows only, so not a unique column.
    onePending: uniqueIndex('pet_one_pending')
      .on(t.ownerId)
      .where(sql`${t.status} = 'pending'`),
  }),
);

const licence = pgTable('licence', {
  petId: uuid('pet_id')
    .primaryKey()
    .references(() => pet.id),
});

const areas: InfoModelArea[] = [
  { id: 'people', title: 'People', description: 'Owners.', files: ['owner.ts'] },
  { id: 'animals', title: 'Animals', description: 'Pets.', files: ['pet.ts'] },
];

describe('describeTables', () => {
  const tables = describeTables({
    'owner.ts': { owner, notATable: 42 },
    'pet.ts': { pet, licence },
  });

  it('finds every table, sorted by name, and ignores other exports', () => {
    expect(tables.map((t) => [t.name, t.file])).toEqual([
      ['licence', 'pet.ts'],
      ['owner', 'owner.ts'],
      ['pet', 'pet.ts'],
    ]);
  });

  it('marks keys, nullability and uniqueness, ignoring partial unique indexes', () => {
    const p = tables.find((t) => t.name === 'pet')!;
    expect(p.columns).toEqual([
      {
        name: 'id',
        type: 'uuid',
        primaryKey: true,
        foreignKey: false,
        notNull: true,
        unique: false,
      },
      {
        name: 'owner_id',
        type: 'uuid',
        primaryKey: false,
        foreignKey: true,
        notNull: true,
        unique: false,
      },
      {
        name: 'sitter_id',
        type: 'uuid',
        primaryKey: false,
        foreignKey: true,
        notNull: false,
        unique: false,
      },
      {
        name: 'status',
        type: 'text',
        primaryKey: false,
        foreignKey: false,
        notNull: true,
        unique: false,
      },
    ]);
    expect(tables.find((t) => t.name === 'owner')!.columns[1]).toMatchObject({
      name: 'email',
      unique: true,
    });
  });

  it('describes foreign keys: optional when nullable, one-to-one when unique', () => {
    expect(tables.find((t) => t.name === 'pet')!.foreignKeys).toEqual([
      { columns: ['owner_id'], targetTable: 'owner', optional: false, oneToOne: false },
      { columns: ['sitter_id'], targetTable: 'owner', optional: true, oneToOne: false },
    ]);
    expect(tables.find((t) => t.name === 'licence')!.foreignKeys).toEqual([
      { columns: ['pet_id'], targetTable: 'pet', optional: false, oneToOne: true },
    ]);
  });

  describe('PlantUML', () => {
    it('draws an area with its columns and the tables it references as grey stubs', () => {
      const puml = areaPuml(areas[1]!, tables);
      expect(puml).toMatch(/^@startuml animals\n/);
      expect(puml).toContain('entity "pet" as t_pet {\n  * **id** : uuid <<PK>>\n  --\n');
      expect(puml).toContain('  sitter_id : uuid <<FK>>\n');
      expect(puml).toContain('entity "owner" as t_owner <<external>>');
      expect(puml).toContain('t_pet }o--|| t_owner : owner_id');
      expect(puml).toContain('t_pet }o--o| t_owner : sitter_id');
      expect(puml).toContain('t_licence ||--|| t_pet : pet_id');
      expect(puml).not.toContain('email');
    });

    it('draws one line per pair of tables in the overview, mandatory if any key is', () => {
      const puml = overviewPuml([{ ...areas[0]!, files: ['owner.ts', 'pet.ts'] }], tables);
      expect(puml.match(/t_pet .* t_owner/g)).toEqual(['t_pet }o--|| t_owner']);
      expect(puml).toContain('package "People" {');
    });

    it('links each area diagram from the README', () => {
      const md = readmeMarkdown(areas, tables);
      expect(md).toContain('The 3 tables of the TaidoHub database');
      expect(md).toContain('![Overview of the information model](overview.svg)');
      expect(md).toContain(
        '## Animals\n\nPets. 2 tables, from `pet.ts`.\n\n![Animals](animals.svg)',
      );
      expect(Object.keys(buildInfoModel(areas, tables)).sort()).toEqual([
        'README.md',
        'animals.puml',
        'overview.puml',
        'people.puml',
      ]);
    });
  });
});

describe('areas', () => {
  it('reports schema files without an area, and area files that do not exist', () => {
    expect(checkAreas(areas, ['owner.ts', 'toy.ts'])).toEqual({
      unmapped: ['toy.ts'],
      missing: ['pet.ts'],
    });
  });

  it('places every schema file in exactly one area', () => {
    const files = readdirSync(resolve(import.meta.dirname, '../schema')).filter(
      (f) => f.endsWith('.ts') && f !== 'index.ts' && !f.endsWith('.spec.ts'),
    );
    expect(checkAreas(INFO_MODEL_AREAS, files)).toEqual({ unmapped: [], missing: [] });
    const listed = INFO_MODEL_AREAS.flatMap((a) => a.files);
    expect(new Set(listed).size).toBe(listed.length);
  });
});
