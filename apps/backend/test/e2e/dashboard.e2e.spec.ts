import { type NestExpressApplication } from '@nestjs/platform-express';
import { AttentionSummarySchema } from '@repo/contracts/dashboard';
import { inArray } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { BETTER_AUTH, type Auth } from '../../src/infrastructure/auth/better-auth.js';
import { DRIZZLE, type DrizzleDb } from '../../src/infrastructure/database/client.js';
import {
  featureFlag,
  organisationMembership,
  organisations,
  user as userTable,
} from '../../src/infrastructure/database/schema/index.js';
import { buildTestApp, hasDatabase } from '../helpers/app-factory.js';

/**
 * The dashboard's attention counts against the real app: a signed-in user
 * with nothing to do gets an empty list, and a club's instructor sees a join
 * request to the club, which the applicant and another club's admin do not.
 * The other kinds are counted by their own modules' services, whose scoping
 * their own suites cover; the unit spec covers how they are added up.
 */
const PASSWORD = 'dashboard-e2e-password-123';
const ORIGIN = (process.env.WEB_ORIGIN ?? 'http://localhost:5173').split(',')[0]!.trim();

type Name = 'applicant' | 'instructor' | 'otherAdmin';

describe.skipIf(!hasDatabase())('Dashboard attention (integration)', () => {
  let app: NestExpressApplication;
  let close: () => Promise<void>;
  let db: DrizzleDb;
  const stamp = Date.now();
  const userIds: string[] = [];
  const orgIds: string[] = [];
  const agents = {} as Record<Name, request.Agent>;
  const ids = {} as Record<Name, string>;
  let clubId: string;

  const setFlag = (enabled: boolean) =>
    db
      .insert(featureFlag)
      .values({ code: 'club-join-requests', enabled })
      .onConflictDoUpdate({ target: featureFlag.code, set: { enabled } });

  const signIn = async (name: Name) => {
    const email = `dashboard-${name}-${stamp}@example.com`;
    const created = await app
      .get<Auth>(BETTER_AUTH)
      .api.signUpEmail({ body: { email, password: PASSWORD, name } });
    userIds.push(created.user.id);
    ids[name] = created.user.id;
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

  const attention = async (name: Name) =>
    AttentionSummarySchema.parse(
      (await agents[name].get('/api/dashboard/attention').expect(200)).body,
    ).items;

  beforeAll(async () => {
    ({ app, close } = await buildTestApp());
    db = app.get<DrizzleDb>(DRIZZLE);
    for (const name of ['applicant', 'instructor', 'otherAdmin'] as const) await signIn(name);
    clubId = await club('DA');
    const otherClubId = await club('DB');
    await db.insert(organisationMembership).values([
      { userId: ids.instructor, organisationId: clubId, role: 'instructor' },
      { userId: ids.otherAdmin, organisationId: otherClubId, role: 'orgadmin' },
    ]);
    await setFlag(true);
  });

  afterAll(async () => {
    await setFlag(false);
    if (userIds.length > 0) await db.delete(userTable).where(inArray(userTable.id, userIds));
    if (orgIds.length > 0) await db.delete(organisations).where(inArray(organisations.id, orgIds));
    await close();
  });

  it('needs a session', async () => {
    expect((await request(app.getHttpServer()).get('/api/dashboard/attention')).status).toBe(401);
  });

  it('gives an empty list when nothing needs attention', async () => {
    expect(await attention('applicant')).toEqual([]);
    expect(await attention('instructor')).toEqual([]);
  });

  it("counts a join request for the club's instructor only", async () => {
    await agents.applicant
      .post('/api/club-join-requests')
      .set('Origin', ORIGIN)
      .send({ organisationId: clubId })
      .expect(201);
    expect(await attention('instructor')).toEqual([
      { kind: 'joinRequests', count: 1, href: '/dashboard#join-requests', date: null },
    ]);
    expect(await attention('applicant')).toEqual([]);
    expect(await attention('otherAdmin')).toEqual([]);
  });
});
