import { is } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import * as schema from '../schema/index.js';

import { PSEUDONYMISE_STATEMENTS } from './copy-clean.js';
import { COPY_POLICY } from './copy-policy.js';

// The schema exports some tables under two names (`user`), so dedupe by SQL name.
const tables = [
  ...new Map(
    (Object.values(schema) as unknown[])
      .filter((value): value is PgTable => is(value, PgTable))
      .map((table) => getTableConfig(table))
      .map((config) => [config.name, config] as const),
  ).values(),
];

describe('COPY_POLICY', () => {
  it('classifies every table of the schema, and no other', () => {
    expect(Object.keys(COPY_POLICY).sort()).toEqual(tables.map((t) => t.name).sort());
  });

  it('classifies every column of every copied table, and no other', () => {
    for (const table of tables) {
      const policy = COPY_POLICY[table.name];
      if (policy?.kind !== 'rows') continue;
      expect(Object.keys(policy.columns).sort(), table.name).toEqual(
        table.columns.map((c) => c.name).sort(),
      );
    }
  });

  it('has a statement for every pseudonymised column, and none for others', () => {
    const policy = Object.entries(COPY_POLICY).flatMap(([table, p]) =>
      p.kind === 'rows'
        ? Object.entries(p.columns)
            .filter(([, rule]) => rule === 'pseudonymise')
            .map(([column]) => `${table}.${column}`)
        : [],
    );
    const statements = PSEUDONYMISE_STATEMENTS.flatMap((s) => s.columns);
    expect([...new Set(statements)].sort()).toEqual(policy.sort());
  });

  it('truncates no table that a copied table references', () => {
    // copy-clean truncates without CASCADE, so such a reference would make
    // every copy fail; this catches it before a deploy does.
    for (const table of tables) {
      if (COPY_POLICY[table.name]?.kind !== 'rows') continue;
      for (const fk of table.foreignKeys) {
        const target = getTableConfig(fk.reference().foreignTable).name;
        expect(COPY_POLICY[target]?.kind, `${table.name} → ${target}`).toBe('rows');
      }
    }
  });
});
