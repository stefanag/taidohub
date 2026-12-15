import { type NestExpressApplication } from '@nestjs/platform-express';
import { BeltRankSchema } from '@repo/contracts/ranks';
import { eq, inArray } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { BETTER_AUTH, type Auth } from '../../src/infrastructure/auth/better-auth.js';
import { DRIZZLE, type DrizzleDb } from '../../src/infrastructure/database/client.js';
import {
  beltRanks,
  beltSystems,
  storedFiles,
  user as userTable,
} from '../../src/infrastructure/database/schema/index.js';
import { buildTestApp, hasDatabase } from '../helpers/app-factory.js';

/**
 * Stored files against the real app, database and file area, through the
 * first purpose that uses them (belt pictures): only a sysadmin sets or
 * removes a rank's picture, the picture is a public file anyone reads at
 * /files/… (here served by the app; Caddy in staging and production), any
 * signed-in user also reads it through /api/files/:id, and what isn't a safe
 * picture is refused. Replacing or removing a picture deletes its file.
 */
const PASSWORD = 'belt-image-e2e-password-123';
const ORIGIN = (process.env.WEB_ORIGIN ?? 'http://localhost:5173').split(',')[0]!.trim();
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('not really the rest of a png'),
]);

describe.skipIf(!hasDatabase())('Stored files: belt pictures (integration)', () => {
  let app: NestExpressApplication;
  let close: () => Promise<void>;
  let db: DrizzleDb;
  const stamp = Date.now();
  const slug = `e2e-belt-${stamp}`;
  const userIds: string[] = [];
  let systemId: string;
  let rankId: string;
  const agents = {} as Record<'admin' | 'member', request.Agent>;

  const signIn = async (name: keyof typeof agents) => {
    const email = `belt-${name}-${stamp}@example.com`;
    const created = await app
      .get<Auth>(BETTER_AUTH)
      .api.signUpEmail({ body: { email, password: PASSWORD, name } });
    userIds.push(created.user.id);
    if (name === 'admin') {
      await db.update(userTable).set({ role: 'sysadmin' }).where(eq(userTable.id, created.user.id));
    }
    agents[name] = request.agent(app.getHttpServer());
    await agents[name]
      .post('/api/auth/sign-in/email')
      .set('Origin', ORIGIN)
      .send({ email, password: PASSWORD });
  };

  beforeAll(async () => {
    ({ app, close } = await buildTestApp());
    db = app.get<DrizzleDb>(DRIZZLE);
    const [system] = await db
      .insert(beltSystems)
      .values({ code: `e2e-${stamp}`, nameEn: 'E2E', nameSv: 'E2E', nameFi: 'E2E' })
      .returning();
    systemId = system!.id;
    const [rank] = await db
      .insert(beltRanks)
      .values({
        systemId,
        level: 1,
        nameRomaji: 'E2E',
        beltColor: '#FFFFFF',
        publiclyVisible: true,
        slug,
      })
      .returning();
    rankId = rank!.id;
    await signIn('admin');
    await signIn('member');
  });

  afterAll(async () => {
    await db.delete(beltRanks).where(eq(beltRanks.id, rankId));
    await db.delete(beltSystems).where(eq(beltSystems.id, systemId));
    if (userIds.length > 0) await db.delete(userTable).where(inArray(userTable.id, userIds));
    await close();
  });

  it('lets only a sysadmin set a picture', async () => {
    const res = await agents.member
      .put(`/api/ranks/${rankId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(PNG);
    expect(res.status).toBe(403);
  });

  let firstUrl: string;
  let firstFileId: string;

  it('stores a picture as a public file that anyone can read at /files/…', async () => {
    const set = await agents.admin
      .put(`/api/ranks/${rankId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .set('X-File-Name', encodeURIComponent('shodan bälte.png'))
      .send(PNG);
    expect(set.status).toBe(200);
    const rank = BeltRankSchema.parse(set.body);
    expect(rank.imageUrl).toMatch(/^\/files\/[0-9a-f-]{36}\.png$/);
    firstUrl = rank.imageUrl!;
    firstFileId = firstUrl.slice('/files/'.length, -'.png'.length);

    const [row] = await db.select().from(storedFiles).where(eq(storedFiles.id, firstFileId));
    expect(row).toMatchObject({
      purpose: 'belt-image',
      visibility: 'public',
      contentType: 'image/png',
      sizeBytes: PNG.length,
      originalName: 'shodan bälte.png',
    });

    const read = await request(app.getHttpServer()).get(firstUrl).buffer(true);
    expect(read.status).toBe(200);
    expect(read.headers['content-type']).toBe('image/png');
    expect(read.headers['content-security-policy']).toContain('sandbox');
    expect(read.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(read.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.compare(read.body as Buffer, PNG)).toBe(0);

    const publicRank = await request(app.getHttpServer()).get(`/api/public/ranks/${slug}`);
    expect(publicRank.body.rank.imageUrl).toBe(firstUrl);
  });

  it('lets a signed-in user read the file through the API, and no one else', async () => {
    const viaApi = await agents.member.get(`/api/files/${firstFileId}`).buffer(true);
    expect(viaApi.status).toBe(200);
    expect(viaApi.headers['content-type']).toBe('image/png');
    expect(viaApi.headers['content-disposition']).toContain('shodan%20b%C3%A4lte.png');
    expect(Buffer.compare(viaApi.body as Buffer, PNG)).toBe(0);

    expect((await request(app.getHttpServer()).get(`/api/files/${firstFileId}`)).status).toBe(401);
  });

  it('replacing the picture deletes the old file', async () => {
    const set = await agents.admin
      .put(`/api/ranks/${rankId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(PNG);
    expect(set.status).toBe(200);
    expect(set.body.imageUrl).not.toBe(firstUrl);
    expect((await request(app.getHttpServer()).get(firstUrl)).status).toBe(404);
    expect(await db.select().from(storedFiles).where(eq(storedFiles.id, firstFileId))).toEqual([]);
    firstUrl = set.body.imageUrl as string;
  });

  it('refuses an SVG with a script, and a picture over 1 MB', async () => {
    const svg = await agents.admin
      .put(`/api/ranks/${rankId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/svg+xml')
      .send(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'));
    expect(svg.status).toBe(400);
    expect(svg.body.error.code).toBe('FILE_INVALID');

    const big = await agents.admin
      .put(`/api/ranks/${rankId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(Buffer.concat([PNG, Buffer.alloc(1024 * 1024)]));
    expect(big.status).toBe(413);
    expect(big.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('removes the picture', async () => {
    const removed = await agents.admin.delete(`/api/ranks/${rankId}/image`).set('Origin', ORIGIN);
    expect(removed.status).toBe(200);
    expect(BeltRankSchema.parse(removed.body).imageUrl).toBeNull();
    expect((await request(app.getHttpServer()).get(firstUrl)).status).toBe(404);
    const publicRank = await request(app.getHttpServer()).get(`/api/public/ranks/${slug}`);
    expect(publicRank.body.rank.imageUrl).toBeNull();
  });
});
