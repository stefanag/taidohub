import { is } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';

import type { InfoModelArea } from './areas.js';

/**
 * Builds the information model (PlantUML entity-relationship diagrams and a
 * Markdown index) from the Drizzle schema, so the documentation can't drift
 * from the tables. Pure: the CLI in `info-model.cli.ts` does the file I/O.
 *
 * Tooling in `infrastructure/database`, like the migrate and seed scripts: it
 * reads table definitions, never the database.
 */

export interface ColumnInfo {
  name: string;
  type: string;
  primaryKey: boolean;
  foreignKey: boolean;
  notNull: boolean;
  unique: boolean;
}

export interface ForeignKeyInfo {
  columns: string[];
  targetTable: string;
  /** Every column of the key is nullable, so the reference is optional. */
  optional: boolean;
  /** The key's columns are unique on their own: one-to-one. */
  oneToOne: boolean;
}

export interface TableInfo {
  name: string;
  file: string;
  columns: ColumnInfo[];
  foreignKeys: ForeignKeyInfo[];
}

/** `schema/<file>.ts` module exports, keyed by file name (`users.ts`). */
export type SchemaModules = Record<string, Record<string, unknown>>;

export function describeTables(modules: SchemaModules): TableInfo[] {
  const tables: TableInfo[] = [];
  for (const [file, exports] of Object.entries(modules)) {
    for (const value of Object.values(exports)) {
      if (is(value, PgTable)) tables.push(describeTable(value, file));
    }
  }
  return tables.sort((a, b) => a.name.localeCompare(b.name));
}

function describeTable(table: PgTable, file: string): TableInfo {
  const config = getTableConfig(table);

  const primary = new Set(config.columns.filter((c) => c.primary).map((c) => c.name));
  for (const pk of config.primaryKeys) for (const c of pk.columns) primary.add(c.name);

  // A column is unique on its own through `.unique()`, a single-column unique
  // constraint, a single-column unique index, or a single-column primary key.
  // A partial unique index (`.where(...)`) doesn't count: unique only among
  // some rows, such as one pending request per user.
  const unique = new Set(config.columns.filter((c) => c.isUnique).map((c) => c.name));
  for (const uc of config.uniqueConstraints) {
    if (uc.columns.length === 1) unique.add(uc.columns[0]!.name);
  }
  for (const idx of config.indexes) {
    const cols = idx.config.columns;
    if (idx.config.unique && !idx.config.where && cols.length === 1) {
      const col = cols[0] as { name?: unknown };
      if (typeof col.name === 'string') unique.add(col.name);
    }
  }
  if (primary.size === 1) unique.add([...primary][0]!);

  const notNull = new Map(config.columns.map((c) => [c.name, c.notNull]));

  const foreignKeys: ForeignKeyInfo[] = config.foreignKeys
    .map((fk) => {
      const ref = fk.reference();
      const columns = ref.columns.map((c) => c.name);
      return {
        columns,
        targetTable: getTableConfig(ref.foreignTable).name,
        optional: columns.every((c) => notNull.get(c) === false),
        oneToOne: columns.length === 1 && unique.has(columns[0]!),
      };
    })
    .sort(
      (a, b) =>
        a.targetTable.localeCompare(b.targetTable) ||
        a.columns.join().localeCompare(b.columns.join()),
    );
  const fkColumns = new Set(foreignKeys.flatMap((fk) => fk.columns));

  return {
    name: config.name,
    file,
    columns: config.columns.map((c) => ({
      name: c.name,
      type: c.getSQLType(),
      primaryKey: primary.has(c.name),
      foreignKey: fkColumns.has(c.name),
      notNull: c.notNull,
      unique: unique.has(c.name) && !primary.has(c.name),
    })),
    foreignKeys,
  };
}

/** Schema files that no area lists, and area files that don't exist. */
export function checkAreas(
  areas: readonly InfoModelArea[],
  files: readonly string[],
): { unmapped: string[]; missing: string[] } {
  const mapped = new Set(areas.flatMap((a) => a.files));
  const present = new Set(files);
  return {
    unmapped: files.filter((f) => !mapped.has(f)).sort(),
    missing: [...mapped].filter((f) => !present.has(f)).sort(),
  };
}

const alias = (table: string): string => `t_${table}`;

const HEADER = [
  "' Generated from the Drizzle schema by `pnpm --filter backend info-model:generate`.",
  "' Do not edit: change the schema and regenerate.",
];

const STYLE = [
  'hide circle',
  'skinparam linetype ortho',
  'skinparam shadowing false',
  'skinparam entity {',
  '  BackgroundColor #FFFFFF',
  '  BorderColor #26508C',
  '}',
  'skinparam entity<<external>> {',
  '  BackgroundColor #EEF1F5',
  '  BorderColor #8A94A6',
  '  FontColor #4A5568',
  '}',
];

/** Crow's foot from the referencing table to the referenced one. */
function relation(table: string, fk: ForeignKeyInfo): string {
  const many = fk.oneToOne ? (fk.optional ? '|o' : '||') : '}o';
  const one = fk.optional ? 'o|' : '||';
  return `${alias(table)} ${many}--${one} ${alias(fk.targetTable)} : ${fk.columns.join(', ')}`;
}

function entity(table: TableInfo): string[] {
  const keys = table.columns.filter((c) => c.primaryKey);
  const rest = table.columns.filter((c) => !c.primaryKey);
  const line = (c: ColumnInfo): string => {
    const marks = [c.primaryKey ? 'PK' : '', c.foreignKey ? 'FK' : '', c.unique ? 'UQ' : '']
      .filter(Boolean)
      .map((m) => `<<${m}>>`)
      .join(' ');
    const name = c.primaryKey ? `**${c.name}**` : c.name;
    return `  ${c.notNull ? '* ' : ''}${name} : ${c.type}${marks ? ` ${marks}` : ''}`;
  };
  return [
    `entity "${table.name}" as ${alias(table.name)} {`,
    ...keys.map(line),
    ...(keys.length > 0 && rest.length > 0 ? ['  --'] : []),
    ...rest.map(line),
    '}',
  ];
}

/** One area: its tables with every column, plus the tables they reference elsewhere. */
export function areaPuml(area: InfoModelArea, tables: readonly TableInfo[]): string {
  const own = tables.filter((t) => area.files.includes(t.file));
  const ownNames = new Set(own.map((t) => t.name));
  const external = [...new Set(own.flatMap((t) => t.foreignKeys.map((fk) => fk.targetTable)))]
    .filter((name) => !ownNames.has(name))
    .sort();

  return [
    `@startuml ${area.id}`,
    ...HEADER,
    ...STYLE,
    `title ${area.title}`,
    '',
    ...own.flatMap((t) => [...entity(t), '']),
    ...external.map((name) => `entity "${name}" as ${alias(name)} <<external>>`),
    ...(external.length > 0
      ? ['hide <<external>> members', 'hide <<external>> stereotype', '']
      : []),
    ...own.flatMap((t) => t.foreignKeys.map((fk) => relation(t.name, fk))),
    '@enduml',
    '',
  ].join('\n');
}

/** Every table, without columns, grouped by area, with every reference. */
export function overviewPuml(
  areas: readonly InfoModelArea[],
  tables: readonly TableInfo[],
): string {
  // One line per pair of tables keeps the overview readable. The line is
  // optional or one-to-one only if every key between the pair is.
  const pairs = new Map<
    string,
    { from: string; to: string; optional: boolean; oneToOne: boolean }
  >();
  for (const t of tables) {
    for (const fk of t.foreignKeys) {
      const key = `${t.name}->${fk.targetTable}`;
      const pair = pairs.get(key);
      if (pair) {
        pair.optional &&= fk.optional;
        pair.oneToOne &&= fk.oneToOne;
      } else {
        pairs.set(key, {
          from: t.name,
          to: fk.targetTable,
          optional: fk.optional,
          oneToOne: fk.oneToOne,
        });
      }
    }
  }
  const relations = [...pairs.values()].map((p) => {
    const many = p.oneToOne ? (p.optional ? '|o' : '||') : '}o';
    return `${alias(p.from)} ${many}--${p.optional ? 'o|' : '||'} ${alias(p.to)}`;
  });
  return [
    '@startuml overview',
    ...HEADER,
    ...STYLE,
    'hide members',
    'left to right direction',
    'title TaidoHub information model: overview',
    '',
    ...areas.flatMap((area) => [
      `package "${area.title}" {`,
      ...tables
        .filter((t) => area.files.includes(t.file))
        .map((t) => `  entity "${t.name}" as ${alias(t.name)}`),
      '}',
      '',
    ]),
    ...relations,
    '@enduml',
    '',
  ].join('\n');
}

/** The index page: what the notation means, then one section per area. */
export function readmeMarkdown(
  areas: readonly InfoModelArea[],
  tables: readonly TableInfo[],
): string {
  const count = (area: InfoModelArea): number =>
    tables.filter((t) => area.files.includes(t.file)).length;
  return [
    '# Information model',
    '',
    '<!-- Generated by `pnpm --filter backend info-model:generate`. Do not edit. -->',
    '',
    `The ${tables.length} tables of the TaidoHub database, generated from the Drizzle schema in`,
    '`apps/backend/src/infrastructure/database/schema/`. Each area has a PlantUML diagram',
    '(`<area>.puml`). The SVGs are rendered when the app is built; sysadmins see them under',
    '*Admin \u2192 System documentation*.',
    '',
    '- `*` marks a column that is `NOT NULL`; **bold** columns form the primary key.',
    '- `<<PK>>`, `<<FK>>` and `<<UQ>>` mark primary-key, foreign-key and unique columns.',
    '- Lines are foreign keys, in crow’s-foot notation: the referencing table has the',
    '  fork, and an open circle means the reference is optional (the column is nullable).',
    '- Grey boxes are tables from another area that the area’s tables reference.',
    '',
    '## Overview',
    '',
    'Every table, grouped by area, with every reference.',
    '',
    '![Overview of the information model](overview.svg)',
    '',
    ...areas.flatMap((area) => [
      `## ${area.title}`,
      '',
      `${area.description} ${count(area)} ${count(area) === 1 ? 'table' : 'tables'}, from ${area.files
        .map((f) => `\`${f}\``)
        .join(', ')}.`,
      '',
      `![${area.title}](${area.id}.svg)`,
      '',
    ]),
  ].join('\n');
}

/** Every generated text file, keyed by its name in `docs/information-model/`. */
export function buildInfoModel(
  areas: readonly InfoModelArea[],
  tables: readonly TableInfo[],
): Record<string, string> {
  const files: Record<string, string> = {
    'README.md': readmeMarkdown(areas, tables),
    'overview.puml': overviewPuml(areas, tables),
  };
  for (const area of areas) files[`${area.id}.puml`] = areaPuml(area, tables);
  return files;
}
