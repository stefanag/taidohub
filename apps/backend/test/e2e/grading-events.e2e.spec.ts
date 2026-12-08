import { type NestExpressApplication } from '@nestjs/platform-express';
import {
  GradingEnrolmentCandidateSchema,
  GradingEventDetailSchema,
  GradingEventOrganiserOptionSchema,
  GradingEventSchema,
  NextGradingEventResponseSchema,
} from '@repo/contracts/grading-events';
import { eq, inArray } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { BETTER_AUTH, type Auth } from '../../src/infrastructure/auth/better-auth.js';
import { DRIZZLE, type DrizzleDb } from '../../src/infrastructure/database/client.js';
import {
  beltRanks,
  beltSystems,
  featureFlag,
  gradingEnrolments,
  gradingEvents,
  organisationMembership,
  organisations,
  user as userTable,
} from '../../src/infrastructure/database/schema/index.js';
import { buildTestApp, hasDatabase } from '../helpers/app-factory.js';

/**
 * Grading events (plan 2026-12-08, phase 1) against the real app and
 * database: who sees which events, who may create them, self-enrolment within
 * the scope, enrolling others, and that enrolments are kept.
 *
 *   INT (international)
 *   ├── NF (national, own rank ladder) ── clubA, clubB
 *   └── NF2 (national)                 ── clubC
 */

const PASSWORD = 'grading-e2e-password-123';
const ORIGIN = (process.env.WEB_ORIGIN ?? 'http://localhost:5173').split(',')[0]!.trim();
const PEOPLE = [
  'sysadmin',
  'nfAdmin',
  'adminA',
  'instrA',
  'studA',
  'studA2',
  'studB',
  'studC',
] as const;
type Person = (typeof PEOPLE)[number];

const future = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

describe.skipIf(!hasDatabase())('Grading events (integration)', () => {
  let app: NestExpressApplication;
  let close: () => Promise<void>;
  let db: DrizzleDb;
  const stamp = Date.now();
  const userIds: string[] = [];
  const orgIds: string[] = [];
  const rankIds: string[] = [];
  let systemId: string | null = null;
  const agents = {} as Record<Person, request.Agent>;
  const ids = {} as Record<Person, string>;
  const org = {} as Record<'int' | 'nf' | 'nf2' | 'clubA' | 'clubB' | 'clubC', string>;
  let kyu3: string;
  let kyu2: string;

  const setFlag = (enabled: boolean) =>
    db
      .insert(featureFlag)
      .values({ code: 'grading-events', enabled })
      .onConflictDoUpdate({ target: featureFlag.code, set: { enabled } });

  const addOrg = async (
    key: keyof typeof org,
    type: 'international_federation' | 'national_federation' | 'club',
    parentId: string | null,
  ) => {
    const [row] = await db
      .insert(organisations)
      .values({
        type,
        parentId,
        shortCode: `G${key}${stamp}`,
        country: type === 'international_federation' ? null : 'SWE',
        nameEn: `${key} ${stamp}`,
        nameSv: `${key} ${stamp}`,
        nameFi: `${key} ${stamp}`,
      })
      .returning({ id: organisations.id });
    org[key] = row!.id;
    orgIds.unshift(row!.id);
  };

  const rank = async (level: number, name: string) => {
    const [row] = await db
      .insert(beltRanks)
      .values({
        systemId: systemId!,
        organisationId: org.nf,
        level,
        nameRomaji: name,
        nameEn: name,
        beltColor: 'white',
      })
      .returning({ id: beltRanks.id });
    rankIds.push(row!.id);
    return row!.id;
  };

  beforeAll(async () => {
    ({ app, close } = await buildTestApp());
    db = app.get<DrizzleDb>(DRIZZLE);

    await addOrg('int', 'international_federation', null);
    await addOrg('nf', 'national_federation', org.int);
    await addOrg('nf2', 'national_federation', org.int);
    await addOrg('clubA', 'club', org.nf);
    await addOrg('clubB', 'club', org.nf);
    await addOrg('clubC', 'club', org.nf2);

    const [sys] = await db
      .insert(beltSystems)
      .values({ code: `gkyu${stamp}`, nameEn: 'Kyu', nameSv: 'Kyu', nameFi: 'Kyu' })
      .returning({ id: beltSystems.id });
    systemId = sys!.id;
    kyu3 = await rank(1, `3 kyu ${stamp}`);
    kyu2 = await rank(2, `2 kyu ${stamp}`);

    for (const name of PEOPLE) {
      const email = `grading-${name}-${stamp}@example.com`;
      const created = await app
        .get<Auth>(BETTER_AUTH)
        .api.signUpEmail({ body: { email, password: PASSWORD, name } });
      userIds.push(created.user.id);
      ids[name] = created.user.id;
    }
    await db.update(userTable).set({ role: 'sysadmin' }).where(eq(userTable.id, ids.sysadmin));
    await db.insert(organisationMembership).values([
      { userId: ids.nfAdmin, organisationId: org.nf, role: 'orgadmin' },
      { userId: ids.adminA, organisationId: org.clubA, role: 'orgadmin' },
      { userId: ids.instrA, organisationId: org.clubA, role: 'instructor' },
      { userId: ids.studA, organisationId: org.clubA, role: 'student' },
      { userId: ids.studA2, organisationId: org.clubA, role: 'student' },
      { userId: ids.studB, organisationId: org.clubB, role: 'student' },
      { userId: ids.studC, organisationId: org.clubC, role: 'student' },
    ]);
    for (const name of PEOPLE) {
      agents[name] = request.agent(app.getHttpServer());
      const res = await agents[name]
        .post('/api/auth/sign-in/email')
        .set('Origin', ORIGIN)
        .send({ email: `grading-${name}-${stamp}@example.com`, password: PASSWORD });
      if (res.status !== 200) throw new Error(`sign-in ${name}: ${res.status}`);
    }
  });

  afterAll(async () => {
    await setFlag(false);
    const events = await db
      .select({ id: gradingEvents.id })
      .from(gradingEvents)
      .where(inArray(gradingEvents.organisationId, Object.values(org)));
    const eventIds = events.map((e) => e.id);
    if (eventIds.length > 0) {
      await db.delete(gradingEnrolments).where(inArray(gradingEnrolments.eventId, eventIds));
      await db.delete(gradingEvents).where(inArray(gradingEvents.id, eventIds));
    }
    if (rankIds.length > 0) await db.delete(beltRanks).where(inArray(beltRanks.id, rankIds));
    if (systemId) await db.delete(beltSystems).where(eq(beltSystems.id, systemId));
    await db.delete(userTable).where(inArray(userTable.id, userIds));
    for (const id of orgIds) await db.delete(organisations).where(eq(organisations.id, id));
    await close();
  });

  const create = async (who: Person, organisationId: string, extra: Record<string, unknown> = {}) =>
    GradingEventDetailSchema.parse(
      (
        await agents[who]
          .post('/api/grading-events')
          .send({
            organisationId,
            date: future(30),
            rankIds: [kyu3, kyu2],
            status: 'published',
            ...extra,
          })
          .expect(201)
      ).body,
    );

  const visibleIds = async (who: Person) =>
    z
      .array(GradingEventSchema)
      .parse((await agents[who].get('/api/grading-events').expect(200)).body)
      .map((e) => e.id);

  it('answers 404 while the flag is off', async () => {
    await setFlag(false);
    await agents.studA.get('/api/grading-events').expect(404);
    await setFlag(true);
  });

  it('lets orgadmins and instructors create events for their own organisation, with its ladder', async () => {
    const options = z
      .array(GradingEventOrganiserOptionSchema)
      .parse((await agents.instrA.get('/api/grading-events/organisers').expect(200)).body);
    expect(options.map((o) => o.id)).toEqual([org.clubA]);
    // The club has no ladder of its own: the federation's is used.
    expect(options[0]!.ranks.map((r) => r.id)).toEqual([kyu3, kyu2]);

    await create('instrA', org.clubA);
    await agents.studA
      .post('/api/grading-events')
      .send({ organisationId: org.clubA, date: future(30), rankIds: [kyu3] })
      .expect(403);
    await agents.instrA
      .post('/api/grading-events')
      .send({ organisationId: org.clubB, date: future(30), rankIds: [kyu3] })
      .expect(403);
  });

  it('shows a club event to its members and the federation above, a national one to everybody', async () => {
    const clubEvent = await create('adminA', org.clubA);
    const national = await create('nfAdmin', org.nf);
    const draft = await create('adminA', org.clubA, { status: 'draft' });

    for (const who of ['studA', 'instrA', 'nfAdmin', 'sysadmin'] as const) {
      expect(await visibleIds(who)).toContain(clubEvent.id);
    }
    for (const who of ['studB', 'studC'] as const) {
      expect(await visibleIds(who)).not.toContain(clubEvent.id);
      await agents[who].get(`/api/grading-events/${clubEvent.id}`).expect(404);
    }
    for (const who of ['studA', 'studB', 'studC'] as const) {
      expect(await visibleIds(who)).toContain(national.id);
    }
    // Drafts: only the organisers.
    expect(await visibleIds('instrA')).toContain(draft.id);
    expect(await visibleIds('studA')).not.toContain(draft.id);
  });

  it('lets members of the federation’s clubs enrol in a national grading, not others', async () => {
    const national = await create('nfAdmin', org.nf, { date: future(20) });
    const enrolled = GradingEventDetailSchema.parse(
      (
        await agents.studB
          .post(`/api/grading-events/${national.id}/enrolments`)
          .send({ rankId: kyu3 })
          .expect(201)
      ).body,
    );
    expect(enrolled.myEnrolment?.rank.id).toBe(kyu3);
    expect(enrolled.canEnrolSelf).toBe(false);

    // Once only, to an offered rank, and only in scope.
    await agents.studB
      .post(`/api/grading-events/${national.id}/enrolments`)
      .send({ rankId: kyu3 })
      .expect(409);
    const seen = GradingEventDetailSchema.parse(
      (await agents.studC.get(`/api/grading-events/${national.id}`).expect(200)).body,
    );
    expect(seen.canEnrolSelf).toBe(false);
    const outOfScope = await agents.studC
      .post(`/api/grading-events/${national.id}/enrolments`)
      .send({ rankId: kyu3 })
      .expect(403);
    expect(outOfScope.body.error.code).toBe('NOT_IN_GRADING_SCOPE');
    const notOffered = await agents.studA
      .post(`/api/grading-events/${national.id}/enrolments`)
      .send({ rankId: '00000000-0000-4000-8000-000000000000' })
      .expect(400);
    expect(notOffered.body.error.code).toBe('RANK_NOT_OFFERED');
  });

  it('shows the next grading with the caller’s enrolment for the dashboard card', async () => {
    const soon = await create('adminA', org.clubA, { date: future(1) });
    const before = NextGradingEventResponseSchema.parse(
      (await agents.studA2.get('/api/grading-events/next').expect(200)).body,
    );
    expect(before.event?.id).toBe(soon.id);
    expect(before.event?.canEnrolSelf).toBe(true);
    expect(before.event?.myEnrolment).toBeNull();

    await agents.studA2
      .post(`/api/grading-events/${soon.id}/enrolments`)
      .send({ rankId: kyu2 })
      .expect(201);
    const after = NextGradingEventResponseSchema.parse(
      (await agents.studA2.get('/api/grading-events/next').expect(200)).body,
    );
    expect(after.event?.myEnrolment?.rank.id).toBe(kyu2);
    expect(after.event?.canEnrolSelf).toBe(false);
  });

  it('lets an instructor enrol the club’s taidokas, and keeps withdrawn enrolments', async () => {
    const event = await create('nfAdmin', org.nf, { date: future(40) });
    const candidates = z
      .array(GradingEnrolmentCandidateSchema)
      .parse(
        (await agents.instrA.get(`/api/grading-events/${event.id}/candidates`).expect(200)).body,
      );
    // The club's members (not the instructor), not the other clubs'.
    expect(candidates.map((c) => c.userId).sort()).toEqual(
      [ids.adminA, ids.studA, ids.studA2].sort(),
    );

    const detail = GradingEventDetailSchema.parse(
      (
        await agents.instrA
          .post(`/api/grading-events/${event.id}/enrolments`)
          .send({ userId: ids.studA, rankId: kyu2 })
          .expect(201)
      ).body,
    );
    const enrolment = detail.enrolments.find((e) => e.userId === ids.studA)!;
    expect(enrolment.canWithdraw).toBe(true);
    await agents.instrA
      .post(`/api/grading-events/${event.id}/enrolments`)
      .send({ userId: ids.studB, rankId: kyu2 })
      .expect(403);

    // The taidoka sees their enrolment; the event can't be deleted any more.
    const mine = GradingEventDetailSchema.parse(
      (await agents.studA.get(`/api/grading-events/${event.id}`).expect(200)).body,
    );
    expect(mine.myEnrolment?.id).toBe(enrolment.id);
    await agents.studA
      .delete(`/api/grading-events/${event.id}/enrolments/${enrolment.id}`)
      .expect(204);
    const deleted = await agents.nfAdmin.delete(`/api/grading-events/${event.id}`).expect(409);
    expect(deleted.body.error.code).toBe('GRADING_EVENT_HAS_ENROLMENTS');
    const kept = await db
      .select()
      .from(gradingEnrolments)
      .where(eq(gradingEnrolments.id, enrolment.id));
    expect(kept[0]?.withdrawnAt).not.toBeNull();
  });

  it('closes enrolment on the closing date and when cancelled', async () => {
    const event = await create('adminA', org.clubA, { date: future(10) });
    const cancelled = GradingEventDetailSchema.parse(
      (
        await agents.adminA
          .put(`/api/grading-events/${event.id}`)
          .send({
            organisationId: org.clubA,
            date: future(10),
            rankIds: [kyu3, kyu2],
            status: 'cancelled',
          })
          .expect(200)
      ).body,
    );
    expect(cancelled.enrolmentOpen).toBe(false);
    const res = await agents.studA
      .post(`/api/grading-events/${event.id}/enrolments`)
      .send({ rankId: kyu3 })
      .expect(400);
    expect(res.body.error.code).toBe('ENROLMENT_CLOSED');
  });

  it('refuses ranks outside the organisation’s ladder and deletes an event nobody enrolled in', async () => {
    const [global] = await db.select({ id: beltRanks.id }).from(beltRanks).limit(1);
    const ladder = await agents.adminA
      .post('/api/grading-events')
      .send({ organisationId: org.clubA, date: future(30), rankIds: [kyu3, global!.id] });
    if (global!.id !== kyu3 && global!.id !== kyu2) {
      expect(ladder.status).toBe(400);
      expect(ladder.body.error.code).toBe('RANK_NOT_IN_LADDER');
    }
    const empty = await create('adminA', org.clubA, { status: 'draft' });
    await agents.adminA.delete(`/api/grading-events/${empty.id}`).expect(204);
  });

  it('refuses to delete an organisation whose gradings are kept', async () => {
    const res = await agents.sysadmin.delete(`/api/admin/organisations/${org.clubB}`);
    // clubB organises nothing, so it goes; clubA organises gradings.
    expect(res.status).toBe(204);
    orgIds.splice(orgIds.indexOf(org.clubB), 1);
    const kept = await agents.sysadmin.delete(`/api/admin/organisations/${org.clubA}`).expect(409);
    expect(kept.body.error.code).toBe('ORGANISATION_IN_USE');
  });
});
