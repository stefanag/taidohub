import { type NestExpressApplication } from '@nestjs/platform-express';
import {
  GradingConditionListItemSchema,
  GradingEnrolmentCandidateSchema,
  GradingEventDetailSchema,
  GradingEventOrganiserOptionSchema,
  GradingEventExaminerCandidateSchema,
  GradingEventSchema,
  GradingExaminerAppointmentSchema,
  GradingReportRowSchema,
  NextGradingEventResponseSchema,
} from '@repo/contracts/grading-events';
import { STF_GRADING_THRESHOLDS } from '@repo/contracts/grading-checklists';
import {
  GradingProtocolSchema,
  GradingProtocolsResponseSchema,
  ProtocolScoreSchema,
} from '@repo/contracts/grading-protocols';
import { AccountExportSchema } from '@repo/contracts/account-export';
import { GradingHistoryResponseSchema } from '@repo/contracts/rank-history';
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
  gradingConditions,
  gradingEnrolments,
  gradingEvents,
  gradingExaminers,
  gradingProtocols,
  rankHistory,
  userProfile,
  organisationMembership,
  organisations,
  user as userTable,
} from '../../src/infrastructure/database/schema/index.js';
import { buildTestApp, hasDatabase } from '../helpers/app-factory.js';

/**
 * Grading events (plan 2026-12-08, phases 1–4) against the real app and
 * database: who sees which events, who may create them, self-enrolment within
 * the scope, enrolling others, that enrolments are kept, the examiner
 * register, reporting results (a pass registered as a verified grading), and
 * conditional passes with their conditions, and the federation report.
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
  'examiner',
  'lowExaminer',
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
  let createdSystem = false;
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

    // The kyu system (code `kyu`): only kyu and mon grades can pass two steps.
    const [existing] = await db
      .select({ id: beltSystems.id })
      .from(beltSystems)
      .where(eq(beltSystems.code, 'kyu'));
    if (existing) {
      systemId = existing.id;
    } else {
      const [sys] = await db
        .insert(beltSystems)
        .values({ code: 'kyu', nameEn: 'Kyu', nameSv: 'Kyu', nameFi: 'Kyu' })
        .returning({ id: beltSystems.id });
      systemId = sys!.id;
      createdSystem = true;
    }
    // As in the kyu system, the higher rank has the lower level; the order is the next-rank chain.
    kyu3 = await rank(3, `3 kyu ${stamp}`);
    kyu2 = await rank(2, `2 kyu ${stamp}`);
    await db.update(beltRanks).set({ nextRankId: kyu2 }).where(eq(beltRanks.id, kyu3));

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
      { userId: ids.examiner, organisationId: org.clubB, role: 'student' },
      { userId: ids.lowExaminer, organisationId: org.clubB, role: 'student' },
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
    await db.delete(rankHistory).where(inArray(rankHistory.userId, userIds));
    const events = await db
      .select({ id: gradingEvents.id })
      .from(gradingEvents)
      .where(inArray(gradingEvents.organisationId, Object.values(org)));
    const eventIds = events.map((e) => e.id);
    if (eventIds.length > 0) {
      await db.delete(rankHistory).where(inArray(rankHistory.eventId, eventIds));
      const enrolmentIds = (
        await db
          .select({ id: gradingEnrolments.id })
          .from(gradingEnrolments)
          .where(inArray(gradingEnrolments.eventId, eventIds))
      ).map((e) => e.id);
      if (enrolmentIds.length > 0) {
        await db
          .delete(gradingConditions)
          .where(inArray(gradingConditions.enrolmentId, enrolmentIds));
        await db
          .delete(gradingProtocols)
          .where(inArray(gradingProtocols.enrolmentId, enrolmentIds));
      }
      await db.delete(gradingEnrolments).where(inArray(gradingEnrolments.eventId, eventIds));
      await db.delete(gradingEvents).where(inArray(gradingEvents.id, eventIds));
    }
    await db
      .delete(gradingExaminers)
      .where(inArray(gradingExaminers.organisationId, Object.values(org)));
    if (rankIds.length > 0) {
      await db.update(beltRanks).set({ nextRankId: null }).where(inArray(beltRanks.id, rankIds));
      await db.delete(beltRanks).where(inArray(beltRanks.id, rankIds));
    }
    if (systemId && createdSystem) await db.delete(beltSystems).where(eq(beltSystems.id, systemId));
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
    expect(options[0]!.ranks.map((r) => r.id).sort()).toEqual([kyu3, kyu2].sort());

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

  it('gives the federation’s score thresholds and the two-step rank of each enrolment', async () => {
    const event = await create('nfAdmin', org.nf, { date: future(45) });
    const detail = GradingEventDetailSchema.parse(
      (
        await agents.instrA
          .post(`/api/grading-events/${event.id}/enrolments`)
          .send({ userId: ids.studA, rankId: kyu3 })
          .expect(201)
      ).body,
    );
    // STF's thresholds. The taidoka holds no grade (as mukyu), so a pass to
    // 3 kyu may also register 2 kyu.
    expect(detail.gradingThresholds).toEqual(STF_GRADING_THRESHOLDS);
    const enrolment = detail.enrolments.find((e) => e.userId === ids.studA)!;
    expect(enrolment.twoStepRank?.id).toBe(kyu2);
    expect(enrolment.twoSteps).toBe(false);

    // A club cannot set thresholds; the federation can, and its gradings use them.
    const refused = await agents.sysadmin
      .patch(`/api/admin/organisations/${org.clubA}`)
      .send({ gradingThresholds: STF_GRADING_THRESHOLDS })
      .expect(400);
    expect(refused.body.error.code).toBe('GRADING_THRESHOLDS_FEDERATION_ONLY');
    const own = { conditionalFrom: 75, passFrom: 80, doubleFrom: 95 };
    await agents.nfAdmin
      .patch(`/api/admin/organisations/${org.nf}`)
      .send({ gradingThresholds: { ...own, conditionalFrom: 85 } })
      .expect(400);
    await agents.nfAdmin
      .patch(`/api/admin/organisations/${org.nf}`)
      .send({ gradingThresholds: own })
      .expect(200);
    const after = GradingEventDetailSchema.parse(
      (await agents.instrA.get(`/api/grading-events/${event.id}`).expect(200)).body,
    );
    expect(after.gradingThresholds).toEqual(own);

    await agents.nfAdmin
      .patch(`/api/admin/organisations/${org.nf}`)
      .send({ gradingThresholds: null })
      .expect(200);
    await agents.instrA
      .delete(`/api/grading-events/${event.id}/enrolments/${enrolment.id}`)
      .expect(204);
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

  // ---------- phase 2: examiners and results ----------

  const appoint = (who: Person, organisationId: string, userId: string, maxRankId: string) =>
    agents[who].post('/api/grading-examiners').send({ organisationId, userId, maxRankId });

  it('lets a federation’s admins keep its examiner register', async () => {
    const federations = z
      .array(GradingEventOrganiserOptionSchema)
      .parse((await agents.nfAdmin.get('/api/grading-examiners/federations').expect(200)).body);
    expect(federations.map((f) => f.id)).toEqual([org.nf]);

    await appoint('nfAdmin', org.nf, ids.examiner, kyu3).expect(201);
    // Appointing again replaces the cap.
    const raised = GradingExaminerAppointmentSchema.parse(
      (await appoint('nfAdmin', org.nf, ids.examiner, kyu2).expect(201)).body,
    );
    expect(raised.maxRank.id).toBe(kyu2);
    await appoint('nfAdmin', org.nf, ids.lowExaminer, kyu3).expect(201);
    const register = z
      .array(GradingExaminerAppointmentSchema)
      .parse(
        (await agents.nfAdmin.get(`/api/grading-examiners?organisationId=${org.nf}`).expect(200))
          .body,
      );
    expect(register.map((a) => [a.userId, a.maxRank.id]).sort()).toEqual(
      [
        [ids.examiner, kyu2],
        [ids.lowExaminer, kyu3],
      ].sort(),
    );

    // Not a member of the federation's clubs; not the caller's federation; a club.
    const outside = await appoint('nfAdmin', org.nf, ids.studC, kyu3).expect(400);
    expect(outside.body.error.code).toBe('NOT_IN_GRADING_SCOPE');
    await appoint('adminA', org.nf, ids.studA, kyu3).expect(403);
    const club = await appoint('adminA', org.clubA, ids.studA, kyu3).expect(400);
    expect(club.body.error.code).toBe('NOT_A_FEDERATION');
    await agents.studA.get(`/api/grading-examiners?organisationId=${org.nf}`).expect(403);

    const mine = z
      .array(GradingExaminerAppointmentSchema)
      .parse((await agents.examiner.get('/api/grading-examiners/mine').expect(200)).body);
    expect(mine.map((a) => a.organisation.id)).toEqual([org.nf]);
  });

  it('lets examiners report results, registering a pass as a verified grading', async () => {
    const event = await create('nfAdmin', org.nf, { date: future(0) });
    const enrol = async (who: Person, rankId: string) =>
      GradingEventDetailSchema.parse(
        (
          await agents[who]
            .post(`/api/grading-events/${event.id}/enrolments`)
            .send({ rankId })
            .expect(201)
        ).body,
      ).myEnrolment!.id;
    const a = await enrol('studA', kyu2);
    const b = await enrol('studB', kyu3);
    const own = await enrol('examiner', kyu3);

    const candidates = z
      .array(GradingEventExaminerCandidateSchema)
      .parse(
        (
          await agents.nfAdmin
            .get(`/api/grading-events/${event.id}/examiner-candidates`)
            .expect(200)
        ).body,
      );
    expect(candidates.map((c) => c.userId).sort()).toEqual([ids.examiner, ids.lowExaminer].sort());
    const notAppointed = await agents.nfAdmin
      .put(`/api/grading-events/${event.id}/examiners`)
      .send({ examiners: [{ userId: ids.studA }] })
      .expect(400);
    expect(notAppointed.body.error.code).toBe('EXAMINER_NOT_APPOINTED');
    const withExaminers = GradingEventDetailSchema.parse(
      (
        await agents.nfAdmin
          .put(`/api/grading-events/${event.id}/examiners`)
          .send({
            examiners: [
              { userId: ids.examiner, isHead: true },
              { userId: ids.lowExaminer, isHead: false },
            ],
          })
          .expect(200)
      ).body,
    );
    expect(withExaminers.examiners.map((x) => x.userId)).toEqual([ids.examiner, ids.lowExaminer]);

    const report = (who: Person, enrolmentId: string, result: 'pass' | 'fail') =>
      agents[who].put(`/api/grading-enrolments/${enrolmentId}/result`).send({ result });
    const code = async (res: request.Test, status: number) =>
      (await res.expect(status)).body.error.code as string;

    expect(await code(report('studA2', a, 'pass'), 403)).toBe('NOT_EVENT_EXAMINER');
    expect(await code(report('lowExaminer', a, 'pass'), 403)).toBe('EXAMINER_CAP_TOO_LOW');
    expect(await code(report('examiner', own, 'pass'), 403)).toBe('CANNOT_GRADE_SELF');

    // The examiner sees every enrolment and which results they may report.
    const asExaminer = GradingEventDetailSchema.parse(
      (await agents.examiner.get(`/api/grading-events/${event.id}`).expect(200)).body,
    );
    expect(asExaminer.isExaminer).toBe(true);
    const canReport = Object.fromEntries(asExaminer.enrolments.map((e) => [e.id, e.canReport]));
    expect(canReport).toEqual({ [a]: true, [b]: true, [own]: false });

    const passed = GradingEventDetailSchema.parse(
      (await report('examiner', a, 'pass').expect(200)).body,
    );
    expect(passed.enrolments.find((e) => e.id === a)).toMatchObject({
      result: 'pass',
      resultByName: 'examiner',
    });
    const history = async (who: Person) =>
      GradingHistoryResponseSchema.parse(
        (await agents[who].get(`/api/grading-events/history/${ids[who]}`).expect(200)).body,
      ).data.filter((r) => r.source === 'event');
    expect(await history('studA')).toMatchObject([
      {
        rankId: kyu2,
        date: event.date,
        result: 'pass',
        verified: true,
        examiner: 'examiner',
        organisationName: event.organisation.nameEn,
        verifiedBy: { id: ids.examiner },
      },
    ]);

    // A fail is kept on the enrolment only.
    await report('lowExaminer', b, 'fail').expect(200);
    expect(await history('studB')).toEqual([]);

    // Someone else's result, withdrawing it, cancelling or moving the event.
    expect(await code(report('lowExaminer', a, 'fail'), 409)).toBe('RESULT_ALREADY_REPORTED');
    expect(
      await code(agents.studA.delete(`/api/grading-events/${event.id}/enrolments/${a}`), 409),
    ).toBe('ENROLMENT_HAS_RESULT');
    expect(
      await code(
        agents.nfAdmin.put(`/api/grading-events/${event.id}`).send({
          organisationId: org.nf,
          date: event.date,
          rankIds: [kyu3, kyu2],
          status: 'cancelled',
        }),
        409,
      ),
    ).toBe('GRADING_EVENT_HAS_RESULTS');

    // The reporting examiner corrects the pass: the grading goes again.
    await report('examiner', a, 'fail').expect(200);
    expect(await history('studA')).toEqual([]);
    await report('examiner', a, 'pass').expect(200);
    expect(await history('studA')).toHaveLength(1);
  });

  it('refuses to enrol a taidoka to a rank they hold or one below it', async () => {
    // studA passed 2 kyu in the results test above; 3 kyu is below it.
    const event = await create('nfAdmin', org.nf, { date: future(7) });
    const asStudA = GradingEventDetailSchema.parse(
      (await agents.studA.get(`/api/grading-events/${event.id}`).expect(200)).body,
    );
    expect([...asStudA.heldRankIds].sort()).toEqual([kyu3, kyu2].sort());
    // Nothing left to grade to.
    expect(asStudA.canEnrolSelf).toBe(false);

    for (const rankId of [kyu2, kyu3]) {
      const self = await agents.studA
        .post(`/api/grading-events/${event.id}/enrolments`)
        .send({ rankId })
        .expect(409);
      expect(self.body.error.code).toBe('RANK_ALREADY_HELD');
    }
    const byInstructor = await agents.instrA
      .post(`/api/grading-events/${event.id}/enrolments`)
      .send({ userId: ids.studA, rankId: kyu3 })
      .expect(409);
    expect(byInstructor.body.error.code).toBe('RANK_ALREADY_HELD');

    const candidates = z
      .array(GradingEnrolmentCandidateSchema)
      .parse(
        (await agents.instrA.get(`/api/grading-events/${event.id}/candidates`).expect(200)).body,
      );
    expect([...(candidates.find((c) => c.userId === ids.studA)?.heldRankIds ?? [])].sort()).toEqual(
      [kyu3, kyu2].sort(),
    );

    // A taidoka who holds only the lower rank can still go for the higher one.
    const asStudA2 = GradingEventDetailSchema.parse(
      (await agents.studA2.get(`/api/grading-events/${event.id}`).expect(200)).body,
    );
    expect(asStudA2.heldRankIds).toEqual([]);
    expect(asStudA2.canEnrolSelf).toBe(true);
  });

  it('follows a conditional pass up until an examiner resolves it', async () => {
    const event = await create('nfAdmin', org.nf, { date: future(0) });
    const enrol = async (who: Person) =>
      GradingEventDetailSchema.parse(
        (
          await agents[who]
            .post(`/api/grading-events/${event.id}/enrolments`)
            .send({ rankId: kyu3 })
            .expect(201)
        ).body,
      ).myEnrolment!.id;
    const a2 = await enrol('studA2');
    const b = await enrol('studB');
    await appoint('nfAdmin', org.nf, ids.lowExaminer, kyu3).expect(201);
    await agents.nfAdmin
      .put(`/api/grading-events/${event.id}/examiners`)
      .send({ examiners: [{ userId: ids.examiner }, { userId: ids.lowExaminer }] })
      .expect(200);

    const conditional = (who: Person, enrolmentId: string, body: Record<string, unknown>) =>
      agents[who]
        .put(`/api/grading-enrolments/${enrolmentId}/result`)
        .send({ result: 'conditional_pass', ...body });
    await conditional('examiner', a2, {}).expect(400);
    const early = await conditional('examiner', a2, {
      condition: { description: 'Redo kata 2', deadline: future(-1) },
    }).expect(400);
    expect(early.body.error.code).toBe('CONDITION_DEADLINE_BEFORE_GRADING');

    const reported = GradingEventDetailSchema.parse(
      (
        await conditional('examiner', a2, {
          condition: { description: 'Redo kata 2', deadline: future(30) },
        }).expect(200)
      ).body,
    );
    expect(reported.enrolments.find((e) => e.id === a2)).toMatchObject({
      result: 'conditional_pass',
      condition: {
        description: 'Redo kata 2',
        deadline: future(30),
        status: 'active',
        responsibleExaminerName: 'examiner',
        canResolve: true,
      },
    });
    await conditional('examiner', b, {
      condition: { description: 'Show the third form', deadline: future(10) },
    }).expect(200);

    const history = async (who: Person) =>
      GradingHistoryResponseSchema.parse(
        (await agents[who].get(`/api/grading-events/history/${ids[who]}`).expect(200)).body,
      ).data.filter((r) => r.source === 'event' && r.date === event.date);
    // No rank yet.
    expect(await history('studA2')).toEqual([]);

    const conditions = async (who: Person, scope: 'responsible' | 'own') =>
      z
        .array(GradingConditionListItemSchema)
        .parse((await agents[who].get(`/api/grading-conditions?scope=${scope}`).expect(200)).body)
        .filter((c) => c.event.id === event.id);
    // The examiner's list, soonest deadline first; the taidoka sees their own.
    expect((await conditions('examiner', 'responsible')).map((c) => c.enrolmentId)).toEqual([
      b,
      a2,
    ]);
    const own = await conditions('studA2', 'own');
    expect(own.map((c) => [c.enrolmentId, c.condition.canResolve])).toEqual([[a2, false]]);
    const conditionA2 = own[0]!.condition.id;
    const conditionB = (await conditions('studB', 'own'))[0]!.condition.id;

    const resolve = (who: Person, id: string, outcome: 'fulfilled' | 'not_fulfilled') =>
      agents[who].post(`/api/grading-conditions/${id}/resolve`).send({ outcome, note: 'Seen' });
    const self = await resolve('studA2', conditionA2, 'fulfilled').expect(403);
    expect(self.body.error.code).toBe('CANNOT_GRADE_SELF');
    // Another examiner of the grading whose cap reaches the rank (D7).
    await resolve('lowExaminer', conditionB, 'not_fulfilled').expect(200);
    expect(await history('studB')).toEqual([]);

    const done = GradingEventDetailSchema.parse(
      (await resolve('examiner', conditionA2, 'fulfilled').expect(200)).body,
    );
    expect(done.enrolments.find((e) => e.id === a2)?.condition).toMatchObject({
      status: 'fulfilled',
      resolvedByName: 'examiner',
      resolutionNote: 'Seen',
    });
    // The rank is dated the grading day (D5), verified by the resolving examiner.
    expect(await history('studA2')).toMatchObject([
      { rankId: kyu3, date: event.date, verified: true, verifiedBy: { id: ids.examiner } },
    ]);

    const again = await resolve('examiner', conditionA2, 'not_fulfilled').expect(409);
    expect(again.body.error.code).toBe('CONDITION_RESOLVED');
    const correct = await agents.examiner
      .put(`/api/grading-enrolments/${a2}/result`)
      .send({ result: 'fail' })
      .expect(409);
    expect(correct.body.error.code).toBe('CONDITION_RESOLVED');
    expect(await conditions('examiner', 'responsible')).toEqual([]);
  });

  it('reports passed gradings to the federations, with score and grades', async () => {
    const today = future(0);
    // The grade studA held before, and the profile the report takes names from.
    await db.insert(rankHistory).values({
      userId: ids.studA,
      rankId: kyu3,
      date: '2026-01-10',
      result: 'pass',
      source: 'external',
      recordedByUserId: ids.sysadmin,
    });
    await db
      .insert(userProfile)
      .values({
        userId: ids.studA,
        firstName: 'Aiko',
        lastName: 'Tanaka',
        dateOfBirth: '2010-05-17',
        sex: 'F',
      })
      .onConflictDoUpdate({
        target: userProfile.userId,
        set: { firstName: 'Aiko', lastName: 'Tanaka', dateOfBirth: '2010-05-17', sex: 'F' },
      });
    // studA's pass from the results test, now with a score: the snapshot is retaken.
    const passed = await db
      .select({ id: gradingEnrolments.id, result: gradingEnrolments.result })
      .from(gradingEnrolments)
      .where(eq(gradingEnrolments.userId, ids.studA));
    const enrolmentId = passed.find((p) => p.result === 'pass')!.id;
    await agents.examiner
      .put(`/api/grading-enrolments/${enrolmentId}/result`)
      .send({ result: 'pass', score: 82 })
      .expect(200);

    // clubA's SB&K number, set after the result: the report reads the club's current one.
    const sbkId = String(Date.now()).slice(-6);
    await db.update(organisations).set({ sbkId }).where(eq(organisations.id, org.clubA));

    const query = (organisationId: string, extra = '') =>
      `organisationId=${organisationId}&from=${today}&to=${today}${extra}`;
    const rows = z
      .array(GradingReportRowSchema)
      .parse((await agents.nfAdmin.get(`/api/grading-results?${query(org.nf)}`).expect(200)).body);
    // The pass and the fulfilled condition; not the fail nor the unfulfilled condition.
    expect(rows.map((r) => r.resultGrade).sort()).toEqual(['2 Kyu', '3 Kyu']);
    expect(rows.find((r) => r.enrolmentId === enrolmentId)).toMatchObject({
      firstName: 'Aiko',
      lastName: 'Tanaka',
      dateOfBirth: '2010-05-17',
      sex: 'F',
      appliedGrade: '3 Kyu',
      score: 82,
      resultGrade: '2 Kyu',
      club: `clubA ${stamp}`,
      sbkId,
      date: today,
    });

    const csv = await agents.nfAdmin.get(`/api/grading-results/csv?${query(org.nf)}`).expect(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.headers['content-disposition']).toContain('attachment');
    const lines = csv.text.replace(/^\uFEFF/, '').split('\r\n');
    expect(lines[0]).toBe(
      'FirstName,LastName,DateOfBirth,Sex,AppliedGrade,Score,ResultGrade,Club,SbkId,Location,Date',
    );
    expect(lines).toContain(
      `Aiko,Tanaka,2010-05-17,F,3 Kyu,82,2 Kyu,clubA ${stamp},${sbkId},,${today}`,
    );

    // Only the organisation's admins (or those above it); without the clubs below on request.
    await agents.adminA.get(`/api/grading-results?${query(org.nf)}`).expect(403);
    await agents.studA.get(`/api/grading-results?${query(org.nf)}`).expect(403);
    await agents.nfAdmin.get(`/api/grading-results?${query(org.int)}`).expect(403);
    expect(
      (await agents.sysadmin.get(`/api/grading-results?${query(org.int)}`).expect(200)).body,
    ).toHaveLength(2);
    expect(
      (
        await agents.sysadmin
          .get(`/api/grading-results?${query(org.int, '&includeDescendants=false')}`)
          .expect(200)
      ).body,
    ).toEqual([]);
    const options = (await agents.nfAdmin.get('/api/grading-results/organisations').expect(200))
      .body as { id: string }[];
    expect(options.map((o) => o.id).sort()).toEqual([org.nf, org.clubA, org.clubB].sort());
  });

  it('includes the user’s grading results and appointments in their data export', async () => {
    const exported = async (who: Person) =>
      AccountExportSchema.parse((await agents[who].get('/api/account/export').expect(200)).body);

    const studA = await exported('studA');
    const pass = studA.gradingResults.find((r) => r.result === 'pass')!;
    expect(pass).toMatchObject({
      rank: { id: kyu2 },
      score: 82,
      examinerName: 'examiner',
      recorded: {
        firstName: 'Aiko',
        lastName: 'Tanaka',
        dateOfBirth: '2010-05-17',
        sex: 'F',
        appliedGrade: '3 Kyu',
        resultGrade: '2 Kyu',
      },
      condition: null,
    });
    // Enrolments without a result are there too.
    expect(studA.gradingResults.some((r) => r.result === null)).toBe(true);

    // A fail and an unfulfilled condition are the taidoka's data as well.
    const studB = await exported('studB');
    expect(studB.gradingResults.map((r) => r.result).sort()).toEqual(
      expect.arrayContaining(['conditional_pass', 'fail']),
    );
    expect(studB.gradingResults.find((r) => r.condition)?.condition).toMatchObject({
      description: 'Show the third form',
      status: 'not_fulfilled',
    });

    expect((await exported('examiner')).examinerAppointments.map((a) => a.organisation.id)).toEqual(
      [org.nf],
    );
  });

  it('refuses results before the grading date, and revokes appointments', async () => {
    // studA2 already holds 3 kyu from the conditions test.
    const later = await create('nfAdmin', org.nf, { date: future(5) });
    const enrolment = GradingEventDetailSchema.parse(
      (
        await agents.studA2
          .post(`/api/grading-events/${later.id}/enrolments`)
          .send({ rankId: kyu2 })
          .expect(201)
      ).body,
    ).myEnrolment!;
    await agents.nfAdmin
      .put(`/api/grading-events/${later.id}/examiners`)
      .send({ examiners: [{ userId: ids.examiner }] })
      .expect(200);
    const early = await agents.examiner
      .put(`/api/grading-enrolments/${enrolment.id}/result`)
      .send({ result: 'pass' })
      .expect(400);
    expect(early.body.error.code).toBe('RESULT_BEFORE_GRADING_DATE');

    const register = z
      .array(GradingExaminerAppointmentSchema)
      .parse(
        (await agents.nfAdmin.get(`/api/grading-examiners?organisationId=${org.nf}`).expect(200))
          .body,
      );
    const low = register.find((r) => r.userId === ids.lowExaminer)!;
    await agents.adminA.delete(`/api/grading-examiners/${low.id}`).expect(403);
    await agents.nfAdmin.delete(`/api/grading-examiners/${low.id}`).expect(204);
    const after = z
      .array(GradingExaminerAppointmentSchema)
      .parse((await agents.lowExaminer.get('/api/grading-examiners/mine').expect(200)).body);
    expect(after).toEqual([]);
  });

  it('lets the examiner pass a taidoka two steps when the score allows it', async () => {
    const event = await create('nfAdmin', org.nf, { date: future(0) });
    await agents.nfAdmin
      .put(`/api/grading-events/${event.id}/examiners`)
      .send({ examiners: [{ userId: ids.examiner, isHead: true }] })
      .expect(200);
    const enrolled = GradingEventDetailSchema.parse(
      (
        await agents.studB
          .post(`/api/grading-events/${event.id}/enrolments`)
          .send({ rankId: kyu3 })
          .expect(201)
      ).body,
    );
    const id = enrolled.myEnrolment!.id;
    const report = (body: Record<string, unknown>) =>
      agents.examiner.put(`/api/grading-enrolments/${id}/result`).send(body);
    const history = async () =>
      GradingHistoryResponseSchema.parse(
        (await agents.studB.get(`/api/grading-events/history/${ids.studB}`).expect(200)).body,
      )
        .data.filter((r) => r.source === 'event' && r.date === event.date)
        .map((r) => r.rankId)
        .sort();

    // Only a pass, and only with a score that reaches the two-step threshold (91).
    await report({ result: 'fail', twoSteps: true }).expect(400);
    const low = await report({ result: 'pass', score: 90, twoSteps: true }).expect(400);
    expect(low.body.error.code).toBe('TWO_STEPS_NOT_ALLOWED');
    expect(await history()).toEqual([]);

    const passed = GradingEventDetailSchema.parse(
      (await report({ result: 'pass', score: 92, twoSteps: true }).expect(200)).body,
    );
    expect(passed.enrolments.find((e) => e.id === id)).toMatchObject({
      result: 'pass',
      twoSteps: true,
      twoStepRank: { id: kyu2 },
    });
    expect(await history()).toEqual([kyu2, kyu3].sort());
    const [row] = await db
      .select({ resultGrade: gradingEnrolments.resultGrade })
      .from(gradingEnrolments)
      .where(eq(gradingEnrolments.id, id));
    expect(row?.resultGrade).toBe('2 Kyu');

    // Corrected to one step: the second grading goes again.
    await report({ result: 'pass', score: 92 }).expect(200);
    expect(await history()).toEqual([kyu3]);
  });

  it('lets each examiner record their own protocol, with a live score', async () => {
    const event = await create('nfAdmin', org.nf, { date: future(0) });
    await agents.nfAdmin
      .put(`/api/grading-events/${event.id}/examiners`)
      .send({ examiners: [{ userId: ids.examiner, isHead: true }] })
      .expect(200);
    // studB holds 3 kyu (the two-step test, corrected to one step).
    const enrolled = GradingEventDetailSchema.parse(
      (
        await agents.studB
          .post(`/api/grading-events/${event.id}/enrolments`)
          .send({ rankId: kyu2 })
          .expect(201)
      ).body,
    );
    const enrolmentId = enrolled.myEnrolment!.id;
    const protocols = (who: Person) =>
      agents[who].get(`/api/grading-enrolments/${enrolmentId}/protocols`);

    // The taidoka sees no draft; outsiders get 404; only examiners record.
    const own = GradingProtocolsResponseSchema.parse((await protocols('studB').expect(200)).body);
    expect(own).toMatchObject({ protocols: [], canRecord: false, form: 'tai_in' });
    await protocols('studA').expect(404);
    const organiser = await agents.nfAdmin
      .post(`/api/grading-enrolments/${enrolmentId}/protocols`)
      .expect(403);
    expect(organiser.body.error.code).toBe('NOT_EVENT_EXAMINER');

    // The head examiner starts a protocol and may still change the form.
    const started = GradingProtocolsResponseSchema.parse(
      (await agents.examiner.post(`/api/grading-enrolments/${enrolmentId}/protocols`).expect(200))
        .body,
    );
    expect(started).toMatchObject({ canRecord: true, canChangeForm: true, form: 'tai_in' });
    const protocol = started.protocols[0]!;
    expect(protocol).toMatchObject({ isHead: true, canEdit: true, score: { technical: 100 } });
    const sei = GradingProtocolsResponseSchema.parse(
      (
        await agents.examiner
          .put(`/api/grading-enrolments/${enrolmentId}/protocol-form`)
          .send({ form: 'sei' })
          .expect(200)
      ).body,
    );
    expect(sei.form).toBe('sei');

    // Marks update the score; a key off the form is refused; the form is then fixed.
    const mark = (key: string) =>
      agents.examiner.put(`/api/grading-protocols/${protocol.id}/marks/${key}`).send({});
    ProtocolScoreSchema.parse((await mark('kiso.rei.shui').expect(200)).body);
    const two = ProtocolScoreSchema.parse((await mark('seiho.shugi.age_uke').expect(200)).body);
    expect(two).toMatchObject({ technical: 98, faults: 2 });
    expect((await mark('sotai.iso.hoko').expect(400)).body.error.code).toBe('UNKNOWN_CHECKPOINT');
    const locked = await agents.examiner
      .put(`/api/grading-enrolments/${enrolmentId}/protocol-form`)
      .send({ form: 'tai_in' })
      .expect(409);
    expect(locked.body.error.code).toBe('PROTOCOL_FORM_LOCKED');
    const cleared = ProtocolScoreSchema.parse(
      (
        await agents.examiner
          .delete(`/api/grading-protocols/${protocol.id}/marks/kiso.rei.shui`)
          .expect(200)
      ).body,
    );
    expect(cleared.technical).toBe(99);

    // Nobody else changes it; notes and points are kept; done means done.
    await agents.nfAdmin
      .put(`/api/grading-protocols/${protocol.id}/marks/kiso.rei.shui`)
      .send({})
      .expect(403);
    const updated = GradingProtocolSchema.parse(
      (
        await agents.examiner
          .patch(`/api/grading-protocols/${protocol.id}`)
          .send({
            notes: { 'seiho.shugi': 'Late block' },
            goodPoints: 'Strong kiai',
            writtenScore: 90,
          })
          .expect(200)
      ).body,
    );
    expect(updated).toMatchObject({
      notes: { 'seiho.shugi': 'Late block' },
      goodPoints: 'Strong kiai',
      writtenScore: 90,
      score: { technical: 99 },
    });
    await agents.examiner.post(`/api/grading-protocols/${protocol.id}/lock`).expect(200);
    const after = await mark('kiso.rei.shui').expect(409);
    expect(after.body.error.code).toBe('PROTOCOL_LOCKED');
    const asOrganiser = GradingProtocolsResponseSchema.parse(
      (await protocols('nfAdmin').expect(200)).body,
    );
    expect(asOrganiser.protocols).toHaveLength(1);
    expect(asOrganiser.protocols[0]).toMatchObject({ canEdit: false, score: { technical: 99 } });
  });

  it('lets the head examiner approve their protocol, which the taidoka then reads', async () => {
    await appoint('nfAdmin', org.nf, ids.lowExaminer, kyu2).expect(201);
    const event = await create('nfAdmin', org.nf, { date: future(0) });
    await agents.nfAdmin
      .put(`/api/grading-events/${event.id}/examiners`)
      .send({
        examiners: [
          { userId: ids.examiner, isHead: true },
          { userId: ids.lowExaminer, isHead: false },
        ],
      })
      .expect(200);
    const enrolled = GradingEventDetailSchema.parse(
      (
        await agents.studB
          .post(`/api/grading-events/${event.id}/enrolments`)
          .send({ rankId: kyu2 })
          .expect(201)
      ).body,
    );
    const enrolmentId = enrolled.myEnrolment!.id;
    const start = async (who: Person) =>
      GradingProtocolsResponseSchema.parse(
        (await agents[who].post(`/api/grading-enrolments/${enrolmentId}/protocols`).expect(200))
          .body,
      ).protocols.find((p) => p.examinerUserId === ids[who])!;
    const head = await start('examiner');
    const second = await start('lowExaminer');
    const mark = (who: Person, id: string, key: string, body: object = {}) =>
      agents[who].put(`/api/grading-protocols/${id}/marks/${key}`).send(body);

    await mark('lowExaminer', second.id, 'kiso.rei.shui').expect(200);
    await mark('lowExaminer', second.id, 'kihon.keri.bui').expect(200);
    await mark('examiner', head.id, 'kiso.rei.shui').expect(200);
    // The head examiner takes a fault over from the second examiner's protocol.
    await mark('examiner', head.id, 'kihon.keri.bui', { copiedFrom: second.id }).expect(200);

    // Only the head examiner approves; the taidoka sees nothing before that.
    const notHead = await agents.lowExaminer
      .post(`/api/grading-protocols/${second.id}/approve`)
      .expect(403);
    expect(notHead.body.error.code).toBe('NOT_HEAD_EXAMINER');
    const before = GradingProtocolsResponseSchema.parse(
      (await agents.studB.get(`/api/grading-enrolments/${enrolmentId}/protocols`).expect(200)).body,
    );
    expect(before.protocols).toEqual([]);

    // Once the head examiner has locked their own protocol, the dashboard asks them to approve it
    // (on top of any left by earlier tests).
    const toApprove = async (who: Person = 'examiner') =>
      (
        (await agents[who].get('/api/dashboard/attention').expect(200)).body.items as {
          kind: string;
          count: number;
        }[]
      ).find((i) => i.kind === 'protocolsToApprove')?.count ?? 0;
    const before0 = await toApprove();
    const second0 = await toApprove('lowExaminer');
    await agents.examiner.post(`/api/grading-protocols/${head.id}/lock`).expect(200);
    expect(await toApprove()).toBe(before0 + 1);
    expect(await toApprove('lowExaminer')).toBe(second0);

    const approved = GradingProtocolsResponseSchema.parse(
      (await agents.examiner.post(`/api/grading-protocols/${head.id}/approve`).expect(200)).body,
    );
    expect(await toApprove()).toBe(before0);
    expect(approved).toMatchObject({ approvedProtocolId: head.id, canApprove: false });
    expect(approved.protocols.every((p) => p.lockedAt !== null && !p.canEdit)).toBe(true);
    expect((await mark('lowExaminer', second.id, 'kiso.rei.zai').expect(409)).body.error.code).toBe(
      'PROTOCOL_LOCKED',
    );
    expect(
      (await agents.examiner.post(`/api/grading-protocols/${head.id}/approve`).expect(409)).body
        .error.code,
    ).toBe('PROTOCOL_ALREADY_APPROVED');

    // The result dialog's prefill, and what the taidoka reads.
    const detail = GradingEventDetailSchema.parse(
      (await agents.examiner.get(`/api/grading-events/${event.id}`).expect(200)).body,
    );
    expect(detail.enrolments.find((e) => e.id === enrolmentId)!.approvedProtocol).toMatchObject({
      id: head.id,
      technicalScore: 98,
    });
    const read = GradingProtocolsResponseSchema.parse(
      (await agents.studB.get(`/api/grading-enrolments/${enrolmentId}/protocols`).expect(200)).body,
    );
    expect(read.protocols.map((p) => p.id)).toEqual([head.id]);
    expect(read.protocols[0]!.marks).toContainEqual({
      checkpointKey: 'kihon.keri.bui',
      points: 1,
      copiedFromProtocolId: second.id,
    });

    // The result records the approved protocol; the taidoka's export carries it.
    await agents.examiner
      .put(`/api/grading-enrolments/${enrolmentId}/result`)
      .send({ result: 'pass', score: 98 })
      .expect(200);
    const [row] = await db
      .select({ protocolId: gradingEnrolments.protocolId })
      .from(gradingEnrolments)
      .where(eq(gradingEnrolments.id, enrolmentId));
    expect(row?.protocolId).toBe(head.id);
    const exported = AccountExportSchema.parse(
      (await agents.studB.get('/api/account/export').expect(200)).body,
    );
    expect(
      exported.gradingResults.find((r) => r.enrolmentId === enrolmentId)!.protocol,
    ).toMatchObject({
      form: 'tai_in',
      examinerName: 'examiner',
      technicalScore: 98,
    });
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
