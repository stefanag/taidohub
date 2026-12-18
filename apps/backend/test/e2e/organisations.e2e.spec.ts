/**
 * Organisation writes over HTTP. The service checks the request-scoped CASL
 * ability (`AbilityFactory.forCurrentRequest()`), so these routes only work
 * when `UserContextInterceptor` binds the signed-in user around the handler;
 * without it every call answered 500.
 */
import { type NestExpressApplication } from '@nestjs/platform-express';
import { OrganisationSchema } from '@repo/contracts/organisations';
import { eq, inArray } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { BETTER_AUTH, type Auth } from '../../src/infrastructure/auth/better-auth.js';
import { DRIZZLE, type DrizzleDb } from '../../src/infrastructure/database/client.js';
import {
  organisationMembership,
  organisations,
  user as userTable,
} from '../../src/infrastructure/database/schema/index.js';
import { buildTestApp, hasDatabase } from '../helpers/app-factory.js';

const PASSWORD = 'org-e2e-password-1';
const ORIGIN = (process.env.WEB_ORIGIN ?? 'http://localhost:5173').split(',')[0]!.trim();

describe.skipIf(!hasDatabase())('Organisations over HTTP', () => {
  let app: NestExpressApplication;
  let close: () => Promise<void>;
  let db: DrizzleDb;
  const stamp = Date.now();
  const userIds: string[] = [];
  const orgIds: string[] = [];
  const agents = {} as Record<'sysadmin' | 'member' | 'fedadmin', request.Agent>;
  let federationId: string;

  const account = async (name: keyof typeof agents) => {
    const email = `org-${name}-${stamp}@example.com`;
    const created = await app
      .get<Auth>(BETTER_AUTH)
      .api.signUpEmail({ body: { email, password: PASSWORD, name } });
    userIds.push(created.user.id);
    if (name === 'sysadmin')
      await db.update(userTable).set({ role: 'sysadmin' }).where(eq(userTable.id, created.user.id));
    agents[name] = request.agent(app.getHttpServer());
    const res = await agents[name]
      .post('/api/auth/sign-in/email')
      .set('Origin', ORIGIN)
      .send({ email, password: PASSWORD });
    if (res.status !== 200) throw new Error(`sign-in ${name}: ${res.status}`);
  };

  const club = (shortCode: string) => ({
    parentId: federationId,
    type: 'club',
    shortCode,
    slug: shortCode.toLowerCase(),
    country: 'SWE',
    nameEn: `Club ${shortCode}`,
    nameSv: `Klubb ${shortCode}`,
    nameFi: `Seura ${shortCode}`,
    nameJa: null,
    logoUrl: null,
    address: null,
    contactEmail: null,
    headInstructorId: null,
  });

  beforeAll(async () => {
    ({ app, close } = await buildTestApp());
    db = app.get<DrizzleDb>(DRIZZLE);
    const [fed] = await db
      .insert(organisations)
      .values({
        type: 'national_federation',
        shortCode: `OF${stamp}`,
        slug: `org-e2e-federation-${stamp}`,
        country: 'SWE',
        nameEn: 'Org e2e federation',
        nameSv: 'Org e2e förbund',
        nameFi: 'Org e2e liitto',
      })
      .returning({ id: organisations.id });
    federationId = fed!.id;
    orgIds.push(federationId);
    await account('sysadmin');
    await account('member');
    await account('fedadmin');
    await db.insert(organisationMembership).values({
      userId: userIds[2]!,
      organisationId: federationId,
      role: 'orgadmin',
    });
  });

  afterAll(async () => {
    await db.delete(userTable).where(inArray(userTable.id, userIds));
    await db.delete(organisations).where(inArray(organisations.id, orgIds));
    await close();
  });

  it('lets a sysadmin create, update and delete a club', async () => {
    const created = await agents.sysadmin
      .post('/api/admin/organisations')
      .set('Origin', ORIGIN)
      .send(club(`OC${stamp % 1_000_000}`));
    expect(created.status).toBe(201);
    const id = OrganisationSchema.parse(created.body).id;
    orgIds.unshift(id);

    const updated = await agents.sysadmin
      .patch(`/api/admin/organisations/${id}`)
      .set('Origin', ORIGIN)
      .send({ nameEn: 'Renamed club' });
    expect(updated.status).toBe(200);
    expect(updated.body.nameEn).toBe('Renamed club');

    const deleted = await agents.sysadmin
      .delete(`/api/admin/organisations/${id}`)
      .set('Origin', ORIGIN);
    expect(deleted.status).toBeLessThan(300);
  });

  it('still refuses a signed-in user who may not manage organisations', async () => {
    const res = await agents.member
      .post('/api/admin/organisations')
      .set('Origin', ORIGIN)
      .send(club(`OM${stamp % 1_000_000}`));
    expect(res.status).toBe(403);
  });

  it("lets a federation's admin set a Swedish club's SB&K number and see it in the club list", async () => {
    const [a, b] = await db
      .insert(organisations)
      .values([
        { ...club(`SA${stamp % 1_000_000}`), type: 'club' as const },
        { ...club(`SB${stamp % 1_000_000}`), type: 'club' as const },
      ])
      .returning({ id: organisations.id });
    orgIds.unshift(a!.id, b!.id);
    const number = String((stamp % 900_000) + 100_000);

    const set = await agents.fedadmin
      .put(`/api/admin/organisations/${a!.id}/sbk-id`)
      .set('Origin', ORIGIN)
      .send({ sbkId: ` ${number} ` });
    expect(set.status).toBe(200);
    expect(OrganisationSchema.parse(set.body).sbkId).toBe(number);

    const listed = await agents.fedadmin.get(`/api/admin/organisations/${federationId}/clubs`);
    expect(listed.status).toBe(200);
    expect(
      (listed.body.data as { id: string; sbkId: string | null }[]).find((c) => c.id === a!.id)
        ?.sbkId,
    ).toBe(number);

    const taken = await agents.fedadmin
      .put(`/api/admin/organisations/${b!.id}/sbk-id`)
      .set('Origin', ORIGIN)
      .send({ sbkId: number });
    expect(taken.status).toBe(409);
    expect(taken.body.error.code).toBe('SBK_ID_TAKEN');

    const invalid = await agents.fedadmin
      .put(`/api/admin/organisations/${b!.id}/sbk-id`)
      .set('Origin', ORIGIN)
      .send({ sbkId: '12a' });
    expect(invalid.status).toBe(400);

    // The number is all a federation's admin may change on the club.
    const rename = await agents.fedadmin
      .patch(`/api/admin/organisations/${a!.id}`)
      .set('Origin', ORIGIN)
      .send({ nameEn: 'Renamed by the federation' });
    expect(rename.status).toBe(403);

    const refused = await agents.member
      .put(`/api/admin/organisations/${a!.id}/sbk-id`)
      .set('Origin', ORIGIN)
      .send({ sbkId: null });
    expect(refused.status).toBe(403);

    const cleared = await agents.fedadmin
      .put(`/api/admin/organisations/${a!.id}/sbk-id`)
      .set('Origin', ORIGIN)
      .send({ sbkId: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.sbkId).toBeNull();
  });
});
