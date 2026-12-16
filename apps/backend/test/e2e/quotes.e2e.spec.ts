import { type NestExpressApplication } from '@nestjs/platform-express';
import { QuoteFileSchema, QuoteSchema } from '@repo/contracts/quotes';
import { eq, inArray } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { BETTER_AUTH, type Auth } from '../../src/infrastructure/auth/better-auth.js';
import { DRIZZLE, type DrizzleDb } from '../../src/infrastructure/database/client.js';
import {
  organisationMembership,
  organisations,
  quotes,
  user as userTable,
} from '../../src/infrastructure/database/schema/index.js';
import { buildTestApp, hasDatabase } from '../helpers/app-factory.js';

/**
 * Dashboard quotes against the real app and database
 * (docs/superpowers/plans/2026-12-16-dashboard-and-quotes.md and
 * 2026-12-16-multilingual-quotes.md): a club's instructor manages its quotes,
 * each in three languages, and no other club's; only sysadmin manages the
 * system standard quotes; a club member's random quote comes from the club's
 * own quotes together with the system's, unless the club turned the system's
 * off; a background is a private file signed-in users read.
 */
const PASSWORD = 'quotes-e2e-password-123';
const ORIGIN = (process.env.WEB_ORIGIN ?? 'http://localhost:5173').split(',')[0]!.trim();
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('rest of a jpeg')]);

type Name = 'admin' | 'instructor' | 'student' | 'outsider' | 'otherAdmin' | 'fedAdmin';

const TEXT = { sv: 'Att hålla i är styrka.', en: 'Perseverance is strength.', fi: 'Sinnikkyys.' };

describe.skipIf(!hasDatabase())('Quotes (integration)', () => {
  let app: NestExpressApplication;
  let close: () => Promise<void>;
  let db: DrizzleDb;
  const stamp = Date.now();
  const userIds: string[] = [];
  const orgIds: string[] = [];
  const systemQuoteIds: string[] = [];
  const agents = {} as Record<Name, request.Agent>;
  const ids = {} as Record<Name, string>;
  let clubId: string;
  let otherClubId: string;
  let quoteId: string;

  const signIn = async (name: Name) => {
    const email = `quotes-${name}-${stamp}@example.com`;
    const created = await app
      .get<Auth>(BETTER_AUTH)
      .api.signUpEmail({ body: { email, password: PASSWORD, name } });
    userIds.push(created.user.id);
    ids[name] = created.user.id;
    if (name === 'admin') {
      await db.update(userTable).set({ role: 'sysadmin' }).where(eq(userTable.id, created.user.id));
    }
    agents[name] = request.agent(app.getHttpServer());
    await agents[name]
      .post('/api/auth/sign-in/email')
      .set('Origin', ORIGIN)
      .send({ email, password: PASSWORD });
  };

  const club = async (code: string, type: 'club' | 'national_federation' = 'club') => {
    const [row] = await db
      .insert(organisations)
      .values({
        type,
        shortCode: `${code}${stamp}`,
        nameEn: code,
        nameSv: code,
        nameFi: code,
      })
      .returning({ id: organisations.id });
    orgIds.push(row!.id);
    return row!.id;
  };

  const save = (agent: request.Agent, query: string, body: object) =>
    agent.post(`/api/quotes?${query}`).set('Origin', ORIGIN).send(body);

  beforeAll(async () => {
    ({ app, close } = await buildTestApp());
    db = app.get<DrizzleDb>(DRIZZLE);
    for (const name of [
      'admin',
      'instructor',
      'student',
      'outsider',
      'otherAdmin',
      'fedAdmin',
    ] as const) {
      await signIn(name);
    }
    clubId = await club('QA');
    otherClubId = await club('QB');
    const federationId = await club('QF', 'national_federation');
    await db.insert(organisationMembership).values([
      { userId: ids.instructor, organisationId: clubId, role: 'instructor' },
      { userId: ids.student, organisationId: clubId, role: 'student' },
      { userId: ids.otherAdmin, organisationId: otherClubId, role: 'orgadmin' },
      { userId: ids.fedAdmin, organisationId: federationId, role: 'orgadmin' },
    ]);
  });

  afterAll(async () => {
    if (systemQuoteIds.length > 0)
      await db.delete(quotes).where(inArray(quotes.id, systemQuoteIds));
    if (userIds.length > 0) await db.delete(userTable).where(inArray(userTable.id, userIds));
    if (orgIds.length > 0) await db.delete(organisations).where(inArray(organisations.id, orgIds));
    await close();
  });

  it('lets a club instructor manage its quotes, and refuses students and other clubs', async () => {
    expect((await agents.student.get(`/api/quotes?organisationId=${clubId}`)).status).toBe(403);
    expect((await agents.outsider.get(`/api/quotes?organisationId=${clubId}`)).status).toBe(403);
    expect((await agents.otherAdmin.get(`/api/quotes?organisationId=${clubId}`)).status).toBe(403);

    const created = await save(agents.instructor, `organisationId=${clubId}`, {
      text: { ...TEXT, sv: '  Att hålla i är styrka.  ' },
      originalText: '継続は力なり',
      source: { sv: '', en: 'Japanese proverb' },
      fallbackBackground: 'standard',
    });
    expect(created.status).toBe(201);
    const quote = QuoteSchema.parse(created.body);
    expect(quote).toMatchObject({
      organisationId: clubId,
      text: TEXT,
      source: { sv: null, en: 'Japanese proverb', fi: null },
      imageUrl: null,
    });
    quoteId = quote.id;

    const list = await agents.instructor.get(`/api/quotes?organisationId=${clubId}`).expect(200);
    expect(list.body.map((q: { id: string }) => q.id)).toEqual([quoteId]);

    const body = {
      text: { ...TEXT, sv: 'Ändrad.' },
      fallbackBackground: 'gradient',
    };
    expect(
      (await agents.otherAdmin.put(`/api/quotes/${quoteId}`).set('Origin', ORIGIN).send(body))
        .status,
    ).toBe(403);
    const updated = await agents.instructor
      .put(`/api/quotes/${quoteId}`)
      .set('Origin', ORIGIN)
      .send(body)
      .expect(200);
    expect(updated.body).toMatchObject({
      text: { ...TEXT, sv: 'Ändrad.' },
      fallbackBackground: 'gradient',
    });
  });

  it('refuses a quote missing a language, or a scope that is not given exactly once', async () => {
    for (const text of [
      { ...TEXT, fi: ' ' },
      { sv: TEXT.sv, en: TEXT.en },
    ]) {
      expect(
        (
          await save(agents.instructor, `organisationId=${clubId}`, {
            text,
            fallbackBackground: 'gradient',
          })
        ).status,
      ).toBe(400);
    }
    expect((await agents.instructor.get('/api/quotes')).status).toBe(400);
  });

  it('lets only sysadmin manage the system standard quotes', async () => {
    const body = {
      text: { ...TEXT, fi: `Sinnikkyys on voimaa ${stamp}.` },
      fallbackBackground: 'gradient',
    };
    expect((await save(agents.instructor, 'scope=system', body)).status).toBe(403);
    expect((await agents.instructor.get('/api/quotes?scope=system')).status).toBe(403);
    const created = await save(agents.admin, 'scope=system', body).expect(201);
    expect(created.body.organisationId).toBeNull();
    systemQuoteIds.push(created.body.id as string);
    const list = await agents.admin.get('/api/quotes?scope=system').expect(200);
    expect(list.body.map((q: { id: string }) => q.id)).toContain(created.body.id);
  });

  /** Where `count` random quotes for the agent come from: the club's, or the system's. */
  const draws = async (agent: request.Agent, count: number) => {
    const from = new Set<string | null>();
    for (let i = 0; i < count; i++) {
      const res = await agent.get('/api/quotes/random').expect(200);
      from.add(res.body.quote.organisationId as string | null);
    }
    return from;
  };

  it("mixes a club member's quotes from the club and the system", async () => {
    // One club quote and at least the one system quote created above (other
    // suites may have emptied the seeded ones): 40 draws miss neither except
    // with a chance of about 1 in 500 000 000 000.
    expect(await draws(agents.student, 40)).toEqual(new Set([clubId, null]));
    // Federation members and users without an organisation: the system's only.
    expect(await draws(agents.fedAdmin, 10)).toEqual(new Set([null]));
    expect(await draws(agents.outsider, 10)).toEqual(new Set([null]));
    expect((await request(app.getHttpServer()).get('/api/quotes/random')).status).toBe(401);
  });

  it('lets the club turn the system quotes off, and falls back to them when it has none', async () => {
    const url = `/api/quotes/settings?organisationId=${clubId}`;
    expect((await agents.instructor.get(url).expect(200)).body).toEqual({
      organisationId: clubId,
      includeSystemQuotes: true,
    });
    for (const agent of [agents.student, agents.otherAdmin]) {
      expect(
        (await agent.put(url).set('Origin', ORIGIN).send({ includeSystemQuotes: false })).status,
      ).toBe(403);
    }
    expect(
      (
        await agents.fedAdmin
          .get('/api/quotes/settings?organisationId=' + orgIds[2])
          .set('Origin', ORIGIN)
      ).status,
    ).toBe(400);

    await agents.instructor
      .put(url)
      .set('Origin', ORIGIN)
      .send({ includeSystemQuotes: false })
      .expect(200);
    expect(await draws(agents.student, 10)).toEqual(new Set([clubId]));

    // Another club with the system quotes off but no quotes of its own.
    await agents.otherAdmin
      .put(`/api/quotes/settings?organisationId=${otherClubId}`)
      .set('Origin', ORIGIN)
      .send({ includeSystemQuotes: false })
      .expect(200);
    await db
      .insert(organisationMembership)
      .values({ userId: ids.outsider, organisationId: otherClubId, role: 'student' });
    expect(await draws(agents.outsider, 5)).toEqual(new Set([null]));

    await agents.instructor
      .put(url)
      .set('Origin', ORIGIN)
      .send({ includeSystemQuotes: true })
      .expect(200);
  });

  it("exports a club's quotes as a file and imports it into another club, once", async () => {
    const exported = await agents.instructor
      .get(`/api/quotes/export?organisationId=${clubId}`)
      .expect(200);
    const file = QuoteFileSchema.parse(exported.body);
    expect(file.quotes.length).toBeGreaterThan(0);
    expect(JSON.stringify(file)).not.toMatch(/imageUrl|"id"/);
    expect((await agents.student.get(`/api/quotes/export?organisationId=${clubId}`)).status).toBe(
      403,
    );

    const importInto = (agent: request.Agent, org: string, quotesToImport: unknown[]) =>
      agent
        .post(`/api/quotes/import?organisationId=${org}`)
        .set('Origin', ORIGIN)
        .send({ quotes: quotesToImport });
    // Not into a club one does not manage.
    expect((await importInto(agents.instructor, otherClubId, file.quotes)).status).toBe(403);

    const first = await importInto(agents.otherAdmin, otherClubId, file.quotes).expect(200);
    expect(first.body).toEqual({ imported: file.quotes.length, skipped: 0 });
    // The same file again adds nothing.
    const again = await importInto(agents.otherAdmin, otherClubId, file.quotes).expect(200);
    expect(again.body).toEqual({ imported: 0, skipped: file.quotes.length });
    const listed = await agents.otherAdmin
      .get(`/api/quotes?organisationId=${otherClubId}`)
      .expect(200);
    expect(listed.body).toHaveLength(file.quotes.length);

    // A batch is 1 to 50 complete quotes.
    expect((await importInto(agents.otherAdmin, otherClubId, [])).status).toBe(400);
    expect(
      (await importInto(agents.otherAdmin, otherClubId, Array(51).fill(file.quotes[0]))).status,
    ).toBe(400);
    expect(
      (
        await importInto(agents.otherAdmin, otherClubId, [
          { text: { sv: 'x', en: 'x' }, fallbackBackground: 'gradient' },
        ])
      ).status,
    ).toBe(400);
  });

  it('lets only sysadmin export and import the system standard quotes', async () => {
    expect((await agents.instructor.get('/api/quotes/export?scope=system')).status).toBe(403);
    const file = QuoteFileSchema.parse(
      (await agents.admin.get('/api/quotes/export?scope=system').expect(200)).body,
    );
    const fresh = {
      text: { sv: `Ny ${stamp}`, en: `New ${stamp}`, fi: `Uusi ${stamp}` },
      fallbackBackground: 'gradient' as const,
    };
    const res = await agents.admin
      .post('/api/quotes/import?scope=system')
      .set('Origin', ORIGIN)
      .send({ quotes: [...file.quotes.slice(0, 49), fresh] })
      .expect(200);
    expect(res.body).toEqual({ imported: 1, skipped: Math.min(file.quotes.length, 49) });
    const list = await agents.admin.get('/api/quotes?scope=system').expect(200);
    const added = (list.body as { id: string; text: { en: string } }[]).find(
      (q) => q.text.en === fresh.text.en,
    );
    expect(added).toBeDefined();
    systemQuoteIds.push(added!.id);
  });

  it('lists the clubs one may manage quotes for', async () => {
    const clubs = await agents.instructor.get('/api/quotes/clubs').expect(200);
    expect(clubs.body.map((c: { id: string }) => c.id)).toEqual([clubId]);
    expect((await agents.student.get('/api/quotes/clubs').expect(200)).body).toEqual([]);
  });

  it('stores a background as a private file that only signed-in users read', async () => {
    const set = await agents.instructor
      .put(`/api/quotes/${quoteId}/background`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/jpeg')
      .send(JPEG)
      .expect(200);
    const url = set.body.imageUrl as string;
    expect(url).toMatch(/^\/api\/files\/[0-9a-f-]{36}$/);
    const fileId = url.split('/').pop()!;

    const read = await agents.student.get(url).buffer(true).expect(200);
    expect(read.headers['content-type']).toBe('image/jpeg');
    expect(read.headers['cache-control']).toBe('private, max-age=31536000, immutable');
    expect((await request(app.getHttpServer()).get(url)).status).toBe(401);
    // Never served as a public file.
    expect((await request(app.getHttpServer()).get(`/files/${fileId}.jpg`)).status).toBe(404);

    // SVG is not a photo: refused for this purpose.
    const svg = await agents.instructor
      .put(`/api/quotes/${quoteId}/background`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/svg+xml')
      .send(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'));
    expect(svg.status).toBe(400);
    expect(svg.body.error.code).toBe('FILE_INVALID');

    const other = await agents.otherAdmin
      .put(`/api/quotes/${quoteId}/background`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/jpeg')
      .send(JPEG);
    expect(other.status).toBe(403);
  });

  it('deletes a quote with its background picture', async () => {
    const before = await agents.instructor.get(`/api/quotes?organisationId=${clubId}`).expect(200);
    const url = before.body[0].imageUrl as string;
    expect(
      (await agents.otherAdmin.delete(`/api/quotes/${quoteId}`).set('Origin', ORIGIN)).status,
    ).toBe(403);
    await agents.instructor.delete(`/api/quotes/${quoteId}`).set('Origin', ORIGIN).expect(204);
    expect((await agents.student.get(url)).status).toBe(404);
    expect(await db.select().from(quotes).where(eq(quotes.id, quoteId))).toEqual([]);
  });
});
