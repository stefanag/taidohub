import { type NestExpressApplication } from '@nestjs/platform-express';
import { ShogoTitleSchema } from '@repo/contracts/shogo-titles';
import { eq, inArray } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { BETTER_AUTH, type Auth } from '../../src/infrastructure/auth/better-auth.js';
import { DRIZZLE, type DrizzleDb } from '../../src/infrastructure/database/client.js';
import {
  shogoTitles,
  storedFiles,
  user as userTable,
} from '../../src/infrastructure/database/schema/index.js';
import { buildTestApp, hasDatabase } from '../helpers/app-factory.js';

/**
 * A shogo title's belt picture, like a rank's (files.e2e.spec.ts): only a
 * sysadmin sets or removes it, it is a public `belt-image` file, it shows in
 * the title list, and replacing or removing it deletes the old file.
 */
const PASSWORD = 'shogo-image-e2e-password-123';
const ORIGIN = (process.env.WEB_ORIGIN ?? 'http://localhost:5173').split(',')[0]!.trim();
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('not really the rest of a png'),
]);

describe.skipIf(!hasDatabase())('Shogo title pictures (integration)', () => {
  let app: NestExpressApplication;
  let close: () => Promise<void>;
  let db: DrizzleDb;
  const stamp = Date.now();
  const code = `e2e-${stamp}`;
  const userIds: string[] = [];
  const agents = {} as Record<'admin' | 'member', request.Agent>;

  const signIn = async (name: keyof typeof agents) => {
    const email = `shogo-${name}-${stamp}@example.com`;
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
    await db.insert(shogoTitles).values({
      code,
      nameEn: 'E2E',
      nameSv: 'E2E',
      nameFi: 'E2E',
      nameJa: 'E2E',
      sortOrder: 99,
    });
    await signIn('admin');
    await signIn('member');
  });

  afterAll(async () => {
    await db.delete(shogoTitles).where(eq(shogoTitles.code, code));
    if (userIds.length > 0) await db.delete(userTable).where(inArray(userTable.id, userIds));
    await close();
  });

  const put = (agent: request.Agent) =>
    agent
      .put(`/api/shogo-titles/${code}/image`)
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(PNG);

  it('lets only a sysadmin set a picture', async () => {
    expect((await put(agents.member)).status).toBe(403);
  });

  it('answers 404 for a title that does not exist', async () => {
    const res = await agents.admin
      .put('/api/shogo-titles/no-such-title/image')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(PNG);
    expect(res.status).toBe(404);
  });

  let firstUrl: string;

  it('stores the picture as a public belt-image file, shown in the title list', async () => {
    const res = await put(agents.admin);
    expect(res.status).toBe(200);
    const title = ShogoTitleSchema.parse(res.body);
    expect(title.imageUrl).toMatch(/^\/files\/[0-9a-f-]{36}\.png$/);
    firstUrl = title.imageUrl!;
    const fileId = firstUrl.slice('/files/'.length, -'.png'.length);
    const [file] = await db.select().from(storedFiles).where(eq(storedFiles.id, fileId));
    expect(file).toMatchObject({ purpose: 'belt-image', visibility: 'public' });

    const list = await agents.member.get('/api/shogo-titles');
    const listed = (list.body as { code: string; imageUrl: string | null }[]).find(
      (t) => t.code === code,
    );
    expect(listed?.imageUrl).toBe(firstUrl);
    expect((await request(app.getHttpServer()).get(firstUrl)).status).toBe(200);
  });

  it('replaces the picture and deletes the old file', async () => {
    const res = await put(agents.admin);
    expect(res.status).toBe(200);
    expect(res.body.imageUrl).not.toBe(firstUrl);
    expect((await request(app.getHttpServer()).get(firstUrl)).status).toBe(404);
    firstUrl = res.body.imageUrl as string;
  });

  it('removes the picture', async () => {
    expect(
      (await agents.member.delete(`/api/shogo-titles/${code}/image`).set('Origin', ORIGIN)).status,
    ).toBe(403);
    const removed = await agents.admin
      .delete(`/api/shogo-titles/${code}/image`)
      .set('Origin', ORIGIN);
    expect(removed.status).toBe(200);
    expect(ShogoTitleSchema.parse(removed.body).imageUrl).toBeNull();
    expect((await request(app.getHttpServer()).get(firstUrl)).status).toBe(404);
  });
});
