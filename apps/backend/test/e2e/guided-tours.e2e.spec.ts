import { type NestExpressApplication } from '@nestjs/platform-express';
import { UserToursResponseSchema } from '@repo/contracts/guided-tours';
import { inArray } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { BETTER_AUTH, type Auth } from '../../src/infrastructure/auth/better-auth.js';
import { DRIZZLE, type DrizzleDb } from '../../src/infrastructure/database/client.js';
import { featureFlag, user as userTable } from '../../src/infrastructure/database/schema/index.js';
import { buildTestApp, hasDatabase } from '../helpers/app-factory.js';

/**
 * The guided tours' outcomes against the real app and database: flag gating,
 * that each user reads and writes only their own, and that a later answer
 * replaces the earlier one.
 */
const PASSWORD = 'tour-e2e-password-123';
const ORIGIN = (process.env.WEB_ORIGIN ?? 'http://localhost:5173').split(',')[0]!.trim();

describe.skipIf(!hasDatabase())('Guided tours (integration)', () => {
  let app: NestExpressApplication;
  let close: () => Promise<void>;
  let db: DrizzleDb;
  const stamp = Date.now();
  const userIds: string[] = [];
  const agents = {} as Record<'ada' | 'bo', request.Agent>;

  const setFlag = (enabled: boolean) =>
    db
      .insert(featureFlag)
      .values({ code: 'guided-tour', enabled })
      .onConflictDoUpdate({ target: featureFlag.code, set: { enabled } });

  const signIn = async (name: keyof typeof agents) => {
    const email = `tour-${name}-${stamp}@example.com`;
    const created = await app
      .get<Auth>(BETTER_AUTH)
      .api.signUpEmail({ body: { email, password: PASSWORD, name } });
    userIds.push(created.user.id);
    agents[name] = request.agent(app.getHttpServer());
    await agents[name]
      .post('/api/auth/sign-in/email')
      .set('Origin', ORIGIN)
      .send({ email, password: PASSWORD });
  };

  beforeAll(async () => {
    ({ app, close } = await buildTestApp());
    db = app.get<DrizzleDb>(DRIZZLE);
    await signIn('ada');
    await signIn('bo');
  });

  afterAll(async () => {
    await setFlag(false);
    if (userIds.length > 0) await db.delete(userTable).where(inArray(userTable.id, userIds));
    await close();
  });

  it('answers 404 while the flag is off', async () => {
    await setFlag(false);
    await agents.ada.get('/api/me/tours').expect(404);
    await agents.ada
      .put('/api/me/tours/getting-started')
      .set('Origin', ORIGIN)
      .send({ version: 1, status: 'completed' })
      .expect(404);
  });

  it("records each user's own outcome, and a later answer replaces the earlier", async () => {
    await setFlag(true);
    await agents.ada.get('/api/me/tours').expect(200, []);

    await agents.ada
      .put('/api/me/tours/getting-started')
      .set('Origin', ORIGIN)
      .send({ version: 1, status: 'dismissed' })
      .expect(200);
    const saved = await agents.ada
      .put('/api/me/tours/getting-started')
      .set('Origin', ORIGIN)
      .send({ version: 2, status: 'completed' })
      .expect(200);
    expect(saved.body).toMatchObject({
      tourId: 'getting-started',
      version: 2,
      status: 'completed',
    });

    await agents.ada
      .put('/api/me/tours/club')
      .set('Origin', ORIGIN)
      .send({ version: 1, status: 'dismissed' })
      .expect(200);

    const ada = UserToursResponseSchema.parse(
      (await agents.ada.get('/api/me/tours').expect(200)).body,
    );
    expect(ada.map((t) => [t.tourId, t.version, t.status]).sort()).toEqual([
      ['club', 1, 'dismissed'],
      ['getting-started', 2, 'completed'],
    ]);
    // Another user's answers are their own.
    await agents.bo.get('/api/me/tours').expect(200, []);
  });

  it('rejects unknown tours and statuses, and anonymous callers', async () => {
    await setFlag(true);
    await agents.ada
      .put('/api/me/tours/no-such-tour')
      .set('Origin', ORIGIN)
      .send({ version: 1, status: 'completed' })
      .expect(400);
    await agents.ada
      .put('/api/me/tours/getting-started')
      .set('Origin', ORIGIN)
      .send({ version: 1, status: 'started' })
      .expect(400);
    await request(app.getHttpServer()).get('/api/me/tours').expect(401);
  });
});
