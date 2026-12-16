import { type NestExpressApplication } from '@nestjs/platform-express';
import { QuoteSchema } from '@repo/contracts/quotes';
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
 * (docs/superpowers/plans/2026-12-16-dashboard-and-quotes.md): a club's
 * instructor manages its quotes and no other club's, only sysadmin manages
 * the system standard quotes, the random quote comes from the user's club or
 * else the system, and a background is a private file signed-in users read.
 */
const PASSWORD = 'quotes-e2e-password-123';
const ORIGIN = (process.env.WEB_ORIGIN ?? 'http://localhost:5173').split(',')[0]!.trim();
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('rest of a jpeg')]);

type Name = 'admin' | 'instructor' | 'student' | 'outsider' | 'otherAdmin';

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

  const club = async (code: string) => {
    const [row] = await db
      .insert(organisations)
      .values({
        type: 'club',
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
    for (const name of ['admin', 'instructor', 'student', 'outsider', 'otherAdmin'] as const) {
      await signIn(name);
    }
    clubId = await club('QA');
    otherClubId = await club('QB');
    await db.insert(organisationMembership).values([
      { userId: ids.instructor, organisationId: clubId, role: 'instructor' },
      { userId: ids.student, organisationId: clubId, role: 'student' },
      { userId: ids.otherAdmin, organisationId: otherClubId, role: 'orgadmin' },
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
      lang: 'sv',
      text: '  Att hålla i är styrka.  ',
      originalText: '継続は力なり',
      source: '',
      fallbackBackground: 'standard',
    });
    expect(created.status).toBe(201);
    const quote = QuoteSchema.parse(created.body);
    expect(quote).toMatchObject({
      organisationId: clubId,
      text: 'Att hålla i är styrka.',
      source: null,
      imageUrl: null,
    });
    quoteId = quote.id;

    const list = await agents.instructor.get(`/api/quotes?organisationId=${clubId}`).expect(200);
    expect(list.body.map((q: { id: string }) => q.id)).toEqual([quoteId]);

    const body = { lang: 'sv', text: 'Ändrad.', fallbackBackground: 'gradient' };
    expect(
      (await agents.otherAdmin.put(`/api/quotes/${quoteId}`).set('Origin', ORIGIN).send(body))
        .status,
    ).toBe(403);
    const updated = await agents.instructor
      .put(`/api/quotes/${quoteId}`)
      .set('Origin', ORIGIN)
      .send(body)
      .expect(200);
    expect(updated.body).toMatchObject({ text: 'Ändrad.', fallbackBackground: 'gradient' });
  });

  it('refuses an empty quote or a scope that is not given exactly once', async () => {
    expect(
      (
        await save(agents.instructor, `organisationId=${clubId}`, {
          lang: 'sv',
          text: ' ',
          fallbackBackground: 'gradient',
        })
      ).status,
    ).toBe(400);
    expect((await agents.instructor.get('/api/quotes')).status).toBe(400);
  });

  it('lets only sysadmin manage the system standard quotes', async () => {
    const body = {
      lang: 'fi',
      text: `Sinnikkyys on voimaa ${stamp}.`,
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

  it("gives a random quote from the user's club, else a system standard quote", async () => {
    const own = await agents.student.get('/api/quotes/random?lang=sv').expect(200);
    expect(own.body.quote).toMatchObject({ id: quoteId, organisationId: clubId });

    // The club has no Finnish quote: the system's.
    const fi = await agents.student.get('/api/quotes/random?lang=fi').expect(200);
    expect(fi.body.quote.organisationId).toBeNull();
    expect(fi.body.quote.lang).toBe('fi');

    // Without a club: only system quotes.
    const outsider = await agents.outsider.get('/api/quotes/random?lang=fi').expect(200);
    expect(outsider.body.quote.organisationId).toBeNull();

    expect((await agents.student.get('/api/quotes/random?lang=de')).status).toBe(400);
    expect((await request(app.getHttpServer()).get('/api/quotes/random?lang=sv')).status).toBe(401);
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
