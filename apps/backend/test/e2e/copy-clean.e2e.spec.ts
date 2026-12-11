import postgres from 'postgres';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { cleanCopy } from '../../src/infrastructure/database/copy/copy-clean.js';
import { hasDatabase } from '../helpers/app-factory.js';
import { resetDatabase } from '../helpers/db-reset.js';

/**
 * The copy cleaner against a real database (deploy/hetzner/export-copy.sh
 * runs it on a throwaway copy of production). Seeds one taidoka, one examiner
 * and a deleted account's enrolment with recognisable personal data, cleans,
 * and then searches every row of every table for that data.
 */
const IDS = {
  taidoka: 'copy-e2e-taidoka',
  examiner: 'copy-e2e-examiner',
  club: '11111111-0000-4000-8000-000000000001',
  system: '11111111-0000-4000-8000-000000000002',
  rank: '11111111-0000-4000-8000-000000000003',
  event: '11111111-0000-4000-8000-000000000004',
  enrolment: '11111111-0000-4000-8000-000000000005',
  goneEnrolment: '11111111-0000-4000-8000-000000000006',
  thread: '11111111-0000-4000-8000-000000000007',
};

/** Personal data seeded below; none of it may survive pseudonymisation. */
const PERSONAL = [
  'Riktig',
  'Persson',
  'Granskar',
  'real.example',
  'Hemgatan',
  'Borta',
  'Hemlig anteckning',
  'Personlig feedback',
  'Bra kiai',
  'Gör om hokei',
  '2010-03-15',
  'avatar.png',
];

async function seed(sql: postgres.Sql): Promise<void> {
  await sql.unsafe(`
    INSERT INTO organisations (id, type, short_code, name_en, name_sv, name_fi, contact_email, address)
      VALUES ('${IDS.club}', 'club', 'CPY', 'Copy Club', 'Kopieklubben', 'Kopioseura',
              'ordforande@real.example', 'Dojovägen 1');
    INSERT INTO belt_systems (id, code, name_en, name_sv, name_fi)
      VALUES ('${IDS.system}', 'copy-e2e', 'Copy', 'Kopia', 'Kopio');
    INSERT INTO belt_ranks (id, system_id, level, name_romaji, belt_color)
      VALUES ('${IDS.rank}', '${IDS.system}', 5, 'Gokyu', 'white');
    INSERT INTO "user" (id, email, name, image, "banReason") VALUES
      ('${IDS.taidoka}', 'riktig.persson@real.example', 'Riktig Persson', 'https://real.example/avatar.png', 'Hemlig anteckning'),
      ('${IDS.examiner}', 'granskar@real.example', 'Granskar Granskarsson', NULL, NULL);
    INSERT INTO account (id, "accountId", "providerId", "userId", password)
      VALUES ('copy-e2e-account', '${IDS.taidoka}', 'credential', '${IDS.taidoka}', 'scrypt-hash');
    INSERT INTO session (id, "expiresAt", token, "userId")
      VALUES ('copy-e2e-session', now() + interval '1 day', 'copy-e2e-token', '${IDS.taidoka}');
    INSERT INTO jwks (id, public_key, private_key, created_at)
      VALUES ('copy-e2e-key', 'public', 'private', now());
    INSERT INTO audit_log (entity_type, entity_id, action, after)
      VALUES ('user', '${IDS.taidoka}', 'update', '{"name": "Riktig Persson"}');
    INSERT INTO user_profile (user_id, first_name, last_name, date_of_birth, address_street,
                              citizenships, about_me, sex)
      VALUES ('${IDS.taidoka}', 'Riktig', 'Persson', '2010-03-15', 'Hemgatan 1',
              '{SE}', '{"sv": "Hemlig anteckning"}', 'F');
    INSERT INTO grading_event (id, organisation_id, date, title, notes)
      VALUES ('${IDS.event}', '${IDS.club}', '2026-12-01', 'Höstgradering', 'Hemlig anteckning');
    INSERT INTO grading_enrolment (id, event_id, rank_id, user_id, result, result_at, result_by_user_id,
        taidoka_name, taidoka_first_name, taidoka_last_name, taidoka_birth_date, taidoka_sex, examiner_name)
      VALUES
      ('${IDS.enrolment}', '${IDS.event}', '${IDS.rank}', '${IDS.taidoka}', 'pass', now(), '${IDS.examiner}',
       'Riktig Persson', 'Riktig', 'Persson', '2010-03-15', 'F', 'Granskar Granskarsson'),
      ('${IDS.goneEnrolment}', '${IDS.event}', '${IDS.rank}', NULL, 'pass', now(), NULL,
       'Borta Persson', 'Borta', 'Persson', '2010-03-15', 'M', 'Granskar Granskarsson');
    INSERT INTO grading_protocol (enrolment_id, examiner_user_id, examiner_name, good_points, notes)
      VALUES ('${IDS.enrolment}', '${IDS.examiner}', 'Granskar Granskarsson', 'Bra kiai',
              '{"kiso.rei": "Hemlig anteckning"}');
    INSERT INTO grading_condition (enrolment_id, description, deadline, resolution_note)
      VALUES ('${IDS.enrolment}', 'Gör om hokei', '2027-01-31', 'Hemlig anteckning');
    INSERT INTO rank_history (user_id, rank_id, date, result, source, recorded_by_user_id,
                              examiner_name, notes)
      VALUES ('${IDS.taidoka}', '${IDS.rank}', '2026-12-01', 'pass', 'external', '${IDS.examiner}',
              'Granskar Granskarsson', 'Hemlig anteckning');
    INSERT INTO feedback_thread (id, entity_type, entity_id, student_id)
      VALUES ('${IDS.thread}', 'general', 'x', '${IDS.taidoka}');
    INSERT INTO feedback_comment (thread_id, author_id, body)
      VALUES ('${IDS.thread}', '${IDS.examiner}', 'Personlig feedback');
  `);
}

/** Every row of every table, as JSON text. */
async function everything(sql: postgres.Sql): Promise<string> {
  const tables = await sql<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
  const parts: string[] = [];
  for (const { tablename } of tables) {
    const rows = await sql.unsafe<{ j: string }[]>(
      `SELECT row_to_json(t)::text AS j FROM "${tablename}" t`,
    );
    parts.push(...rows.map((r) => r.j));
  }
  return parts.join('\n');
}

const count = async (sql: postgres.Sql, table: string): Promise<number> =>
  Number((await sql.unsafe<{ n: string }[]>(`SELECT count(*) AS n FROM "${table}"`))[0]!.n);

describe.skipIf(!hasDatabase())('copy-clean (integration)', () => {
  const sql = postgres((process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL)!, {
    max: 1,
    onnotice: () => undefined,
  });

  beforeEach(async () => {
    await resetDatabase();
    await seed(sql);
  });

  afterAll(async () => {
    await resetDatabase();
    await sql.end();
  });

  it('raw: keeps personal data but drops secrets, sessions and the audit log', async () => {
    await cleanCopy(sql, 'raw');

    for (const table of ['account', 'session', 'jwks', 'audit_log']) {
      expect(await count(sql, table), table).toBe(0);
    }
    const [taidoka] = await sql`SELECT email, name FROM "user" WHERE id = ${IDS.taidoka}`;
    expect(taidoka).toEqual({ email: 'riktig.persson@real.example', name: 'Riktig Persson' });
    const [profile] = await sql`SELECT address_street FROM user_profile`;
    expect(profile!.address_street).toBe('Hemgatan 1');
  });

  it('pseudonymised: leaves no personal data in any table', async () => {
    await cleanCopy(sql, 'pseudonymised');

    const all = await everything(sql);
    for (const value of PERSONAL) expect(all, value).not.toContain(value);
    for (const table of ['account', 'session', 'jwks', 'audit_log']) {
      expect(await count(sql, table), table).toBe(0);
    }
  });

  it('pseudonymised: keeps the gradings and gives each person one name everywhere', async () => {
    await cleanCopy(sql, 'pseudonymised');

    const [taidoka] = await sql`SELECT email, name FROM "user" WHERE id = ${IDS.taidoka}`;
    const [examiner] = await sql`SELECT name FROM "user" WHERE id = ${IDS.examiner}`;
    expect(taidoka!.email).toBe(`u-${IDS.taidoka}@example.org`);
    const [profile] = await sql`
      SELECT first_name || ' ' || last_name AS name, date_of_birth::text AS born, sex,
             address_street, citizenships, about_me
      FROM user_profile`;
    expect(profile).toMatchObject({
      name: taidoka!.name,
      born: '2010-07-01',
      address_street: null,
      citizenships: [],
      about_me: null,
    });
    expect(['F', 'M']).toContain(profile!.sex);

    const enrolments = await sql`
      SELECT id, result, taidoka_name, taidoka_birth_date::text AS born, examiner_name
      FROM grading_enrolment ORDER BY id`;
    expect(enrolments).toEqual([
      {
        id: IDS.enrolment,
        result: 'pass',
        taidoka_name: taidoka!.name,
        born: '2010-07-01',
        examiner_name: examiner!.name,
      },
      {
        id: IDS.goneEnrolment,
        result: 'pass',
        taidoka_name: 'Former member',
        born: '2010-07-01',
        examiner_name: 'Examiner',
      },
    ]);
    const [protocol] = await sql`SELECT examiner_name, good_points, notes FROM grading_protocol`;
    expect(protocol).toEqual({ examiner_name: examiner!.name, good_points: null, notes: {} });
    expect(await count(sql, 'rank_history')).toBe(1);
    const [club] = await sql`SELECT contact_email, address FROM organisations`;
    expect(club).toEqual({ contact_email: null, address: 'Dojovägen 1' });
  });

  it('pseudonymised: derives the same name from the same id every time', async () => {
    await cleanCopy(sql, 'pseudonymised');
    const [first] = await sql`SELECT name FROM "user" WHERE id = ${IDS.taidoka}`;
    await resetDatabase();
    await seed(sql);
    await cleanCopy(sql, 'pseudonymised');
    const [second] = await sql`SELECT name FROM "user" WHERE id = ${IDS.taidoka}`;
    expect(second!.name).toBe(first!.name);
  });
});
