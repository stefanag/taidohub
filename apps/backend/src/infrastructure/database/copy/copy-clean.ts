/**
 * Cleans a copy of the database before it leaves its server (see
 * `copy-policy.ts` for what each table and column gets, and
 * `deploy/hetzner/export-copy.sh` for where this runs).
 *
 * Everything runs in one transaction: a copy is either fully cleaned or not
 * changed at all.
 */
import { type Sql } from 'postgres';

import { COPY_POLICY, type ColumnRule } from './copy-policy.js';

export type CopyMode = 'raw' | 'pseudonymised';

export const COPY_MODES: readonly CopyMode[] = ['raw', 'pseudonymised'];

/** Fictional names; a user's pick is derived from their id, so it is stable. */
const FIRST_NAMES = [
  'Aiko', 'Anni', 'Astrid', 'Eeva', 'Elin', 'Emma', 'Hanna', 'Ida',
  'Kaori', 'Linnea', 'Maija', 'Saga', 'Sanna', 'Yuki', 'Ebba', 'Noora',
  'Anton', 'Eero', 'Erik', 'Hiroshi', 'Isak', 'Jonas', 'Kenji', 'Lauri',
  'Leo', 'Mikko', 'Nils', 'Oskar', 'Otto', 'Ville', 'Viktor', 'Takumi',
]; // prettier-ignore
const LAST_NAMES = [
  'Aalto', 'Berg', 'Dahl', 'Ek', 'Forsberg', 'Hakala', 'Heikkinen', 'Holm',
  'Ito', 'Karlsson', 'Koskinen', 'Laine', 'Lind', 'Lindqvist', 'Lundgren', 'Mäkelä',
  'Nakamura', 'Nieminen', 'Nyberg', 'Sato', 'Sjöberg', 'Strand', 'Suzuki', 'Takahashi',
  'Virtanen', 'Wikström', 'Åberg', 'Öhman', 'Salo', 'Kato', 'Söderberg', 'Heino',
]; // prettier-ignore

/** Generic stand-ins for names and texts that have no user to derive from. */
export const PLACEHOLDERS = {
  examiner: 'Examiner',
  formerFirstName: 'Former',
  formerLastName: 'member',
  condition: 'Condition',
  comment: 'Comment hidden in the staging copy.',
} as const;

const sqlArray = (values: readonly string[]): string =>
  `ARRAY[${values.map((v) => `'${v.replaceAll("'", "''")}'`).join(', ')}]`;

/** One of `values`, chosen by byte `byte` of the md5 of the row's `id`. */
const pick = (values: readonly string[], byte: number): string =>
  `(${sqlArray(values)})[get_byte(decode(md5(id), 'hex'), ${byte}) % ${values.length} + 1]`;

/** `pick` for a table whose `id` is a uuid rather than text. */
const byUuid = (picked: string): string => picked.replace('md5(id)', 'md5(id::text)');

/** Birth dates keep their year (age groups and age limits still work). */
const yearOnly = (column: string): string =>
  `CASE WHEN ${column} IS NULL THEN NULL ELSE make_date(extract(year FROM ${column})::int, 7, 1) END`;

const fullName = (alias: string): string => `${alias}.first_name || ' ' || ${alias}.last_name`;

const P = PLACEHOLDERS;

/**
 * The statements behind every `pseudonymise` column, in order. `columns`
 * names what each one rewrites, so `copy-policy.spec.ts` can check that the
 * statements and the policy agree.
 */
export const PSEUDONYMISE_STATEMENTS: readonly { columns: readonly string[]; sql: string }[] = [
  {
    columns: [],
    sql: `CREATE TEMP TABLE copy_person ON COMMIT DROP AS
      SELECT id AS user_id,
        ${pick(FIRST_NAMES, 0)} AS first_name,
        ${pick(LAST_NAMES, 1)} AS last_name,
        ${pick(['F', 'M'], 2)} AS sex
      FROM "user"`,
  },
  {
    columns: ['user.name', 'user.email'],
    sql: `UPDATE "user" u SET
        name = ${fullName('p')},
        email = 'u-' || u.id || '@example.org'
      FROM copy_person p WHERE p.user_id = u.id`,
  },
  {
    columns: [
      'user_profile.first_name',
      'user_profile.last_name',
      'user_profile.date_of_birth',
      'user_profile.sex',
    ],
    sql: `UPDATE user_profile pr SET
        first_name = p.first_name,
        last_name = p.last_name,
        date_of_birth = ${yearOnly('pr.date_of_birth')},
        sex = CASE WHEN pr.sex IS NULL THEN NULL ELSE p.sex END
      FROM copy_person p WHERE p.user_id = pr.user_id`,
  },
  {
    columns: [
      'grading_enrolment.taidoka_first_name',
      'grading_enrolment.taidoka_last_name',
      'grading_enrolment.taidoka_name',
      'grading_enrolment.taidoka_sex',
    ],
    sql: `UPDATE grading_enrolment e SET
        taidoka_first_name = CASE WHEN e.taidoka_first_name IS NULL THEN NULL ELSE p.first_name END,
        taidoka_last_name = CASE WHEN e.taidoka_last_name IS NULL THEN NULL ELSE p.last_name END,
        taidoka_name = CASE WHEN e.taidoka_name IS NULL THEN NULL ELSE ${fullName('p')} END,
        taidoka_sex = CASE WHEN e.taidoka_sex IS NULL THEN NULL ELSE p.sex END
      FROM copy_person p WHERE p.user_id = e.user_id`,
  },
  {
    // Enrolments of deleted accounts keep their snapshot but no name.
    columns: [],
    sql: `UPDATE grading_enrolment SET
        taidoka_first_name = CASE WHEN taidoka_first_name IS NULL THEN NULL ELSE '${P.formerFirstName}' END,
        taidoka_last_name = CASE WHEN taidoka_last_name IS NULL THEN NULL ELSE '${P.formerLastName}' END,
        taidoka_name = CASE WHEN taidoka_name IS NULL THEN NULL ELSE '${P.formerFirstName} ${P.formerLastName}' END,
        taidoka_sex = NULL
      WHERE user_id IS NULL`,
  },
  {
    // Guests (plan 2026-12-19) have no user: a name derived from the row's id.
    columns: [
      'grading_guest_application.first_name',
      'grading_guest_application.last_name',
      'grading_guest_application.birth_date',
      'grading_guest_application.sex',
      'grading_guest_application.email',
    ],
    sql: `UPDATE grading_guest_application SET
        first_name = ${byUuid(pick(FIRST_NAMES, 0))},
        last_name = ${byUuid(pick(LAST_NAMES, 1))},
        birth_date = ${yearOnly('birth_date')},
        sex = ${byUuid(pick(['F', 'M'], 2))},
        email = CASE WHEN email IS NULL THEN NULL ELSE 'g-' || id || '@example.org' END`,
  },
  {
    columns: ['grading_enrolment.taidoka_birth_date'],
    sql: `UPDATE grading_enrolment SET taidoka_birth_date = ${yearOnly('taidoka_birth_date')}
      WHERE taidoka_birth_date IS NOT NULL`,
  },
  {
    columns: ['grading_enrolment.examiner_name'],
    sql: `UPDATE grading_enrolment e SET examiner_name = coalesce(
        (SELECT ${fullName('p')} FROM copy_person p WHERE p.user_id = e.result_by_user_id),
        '${P.examiner}')
      WHERE e.examiner_name IS NOT NULL`,
  },
  {
    columns: ['grading_protocol.examiner_name'],
    sql: `UPDATE grading_protocol g SET examiner_name = coalesce(
        (SELECT ${fullName('p')} FROM copy_person p WHERE p.user_id = g.examiner_user_id),
        '${P.examiner}')`,
  },
  {
    columns: ['rank_history.examiner_name'],
    sql: `UPDATE rank_history SET examiner_name = '${P.examiner}' WHERE examiner_name IS NOT NULL`,
  },
  {
    columns: ['grading_condition.description'],
    sql: `UPDATE grading_condition SET description = '${P.condition}'`,
  },
  {
    columns: ['feedback_comment.body'],
    sql: `UPDATE feedback_comment SET body = '${P.comment}'`,
  },
];

export interface CleanReport {
  mode: CopyMode;
  truncated: string[];
  cleared: string[];
  pseudonymised: string[];
}

const quote = (identifier: string): string => `"${identifier.replaceAll('"', '""')}"`;

function columnsWith(rule: ColumnRule): [string, string][] {
  const out: [string, string][] = [];
  for (const [table, policy] of Object.entries(COPY_POLICY)) {
    if (policy.kind !== 'rows') continue;
    for (const [column, r] of Object.entries(policy.columns)) {
      if (r === rule) out.push([table, column]);
    }
  }
  return out;
}

/** The empty value for a column: NULL where allowed, else an empty one of its type. */
function emptyValue(nullable: boolean, udt: string): string {
  if (nullable) return 'NULL';
  if (udt === 'text' || udt === 'varchar') return "''";
  if (udt === 'jsonb' || udt === 'json') return "'{}'";
  if (udt.startsWith('_')) return "'{}'";
  throw new Error(`copy-clean: no empty value for a NOT NULL ${udt} column`);
}

/**
 * Cleans the database `sql` points at, in place, for `mode`. Never call this
 * on a database that is in use: the CLI (`copy-clean.cli.ts`) checks that.
 */
export async function cleanCopy(sql: Sql, mode: CopyMode): Promise<CleanReport> {
  const truncated = Object.entries(COPY_POLICY)
    .filter(([, p]) => p.kind === 'truncate')
    .map(([table]) => table);
  const report: CleanReport = { mode, truncated, cleared: [], pseudonymised: [] };

  await sql.begin(async (tx) => {
    // No CASCADE: a kept table that references one of these must fail loudly.
    await tx.unsafe(`TRUNCATE TABLE ${truncated.map(quote).join(', ')}`);
    if (mode === 'raw') return;

    const types = await tx<
      { table_name: string; column_name: string; is_nullable: string; udt_name: string }[]
    >`
      SELECT table_name, column_name, is_nullable, udt_name
      FROM information_schema.columns WHERE table_schema = 'public'`;
    const typeOf = new Map(types.map((t) => [`${t.table_name}.${t.column_name}`, t]));

    const byTable = new Map<string, string[]>();
    for (const [table, column] of columnsWith('clear')) {
      const t = typeOf.get(`${table}.${column}`);
      if (!t) throw new Error(`copy-clean: ${table}.${column} is not in the database`);
      const assignment = `${quote(column)} = ${emptyValue(t.is_nullable === 'YES', t.udt_name)}`;
      byTable.set(table, [...(byTable.get(table) ?? []), assignment]);
      report.cleared.push(`${table}.${column}`);
    }
    for (const [table, assignments] of byTable) {
      await tx.unsafe(`UPDATE ${quote(table)} SET ${assignments.join(', ')}`);
    }

    for (const statement of PSEUDONYMISE_STATEMENTS) {
      await tx.unsafe(statement.sql);
      report.pseudonymised.push(...statement.columns);
    }
  });

  return report;
}
