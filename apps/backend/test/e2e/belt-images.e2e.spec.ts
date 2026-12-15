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
  user as userTable,
} from '../../src/infrastructure/database/schema/index.js';
import { buildTestApp, hasDatabase } from '../helpers/app-factory.js';

/**
 * Belt pictures against the real app and database: only a sysadmin sets or
 * removes one, any signed-in user reads it, anyone reads a publicly visible
 * rank's by slug, and what isn't a safe picture is refused.
 */
const PASSWORD = 'belt-image-e2e-password-123';
const ORIGIN = (process.env.WEB_ORIGIN ?? 'http://localhost:5173').split(',')[0]!.trim();
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('not really the rest of a png'),
]);

describe.skipIf(!hasDatabase())('Belt pictures (integration)', () => {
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

  it('stores a picture, which any signed-in user and the public page can read', async () => {
    const set = await agents.admin
      .put(`/api/ranks/${rankId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(PNG);
    expect(set.status).toBe(200);
    const rank = BeltRankSchema.parse(set.body);
    expect(rank.imageUrl).toMatch(new RegExp(`^/api/ranks/${rankId}/image\\?v=\\d+$`));

    const read = await agents.member.get(rank.imageUrl!).buffer(true);
    expect(read.status).toBe(200);
    expect(read.headers['content-type']).toBe('image/png');
    expect(read.headers['content-security-policy']).toContain('sandbox');
    expect(read.headers['cache-control']).toContain('immutable');
    expect(Buffer.compare(read.body as Buffer, PNG)).toBe(0);

    const publicRank = await request(app.getHttpServer()).get(`/api/public/ranks/${slug}`);
    expect(publicRank.body.rank.imageUrl).toMatch(
      new RegExp(`^/api/public/ranks/${slug}/image\\?v=`),
    );
    const publicImage = await request(app.getHttpServer())
      .get(`/api/public/ranks/${slug}/image`)
      .buffer(true);
    expect(publicImage.status).toBe(200);
    expect(publicImage.headers['cache-control']).toContain('public');
  });

  it('refuses an SVG with a script, and a picture over 1 MB', async () => {
    const svg = await agents.admin
      .put(`/api/ranks/${rankId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/svg+xml')
      .send(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'));
    expect(svg.status).toBe(400);
    expect(svg.body.error.code).toBe('BELT_IMAGE_INVALID');

    const big = await agents.admin
      .put(`/api/ranks/${rankId}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(Buffer.concat([PNG, Buffer.alloc(1024 * 1024)]));
    expect(big.status).toBe(413);
  });

  it('removes the picture', async () => {
    const removed = await agents.admin.delete(`/api/ranks/${rankId}/image`).set('Origin', ORIGIN);
    expect(removed.status).toBe(200);
    expect(BeltRankSchema.parse(removed.body).imageUrl).toBeNull();
    expect((await agents.member.get(`/api/ranks/${rankId}/image`)).status).toBe(404);
    expect((await request(app.getHttpServer()).get(`/api/public/ranks/${slug}/image`)).status).toBe(
      404,
    );
  });
});
