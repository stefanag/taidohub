import { type NestExpressApplication } from '@nestjs/platform-express';
import {
  GradingEventDetailSchema,
  GradingGuestApplicationSchema,
  GradingGuestApplicationViewSchema,
  GradingGuestFormSchema,
  GradingGuestLinkSchema,
  GradingReportRowSchema,
  GuestGradingClaimSchema,
} from '@repo/contracts/grading-events';
import { and, eq, inArray } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { BETTER_AUTH, type Auth } from '../../src/infrastructure/auth/better-auth.js';
import { DRIZZLE, type DrizzleDb } from '../../src/infrastructure/database/client.js';
import {
  beltRanks,
  beltSystems,
  featureFlag,
  gradingEnrolments,
  gradingEventExaminers,
  gradingEventRanks,
  gradingEvents,
  gradingExaminers,
  gradingGuestApplications,
  organisationMembership,
  organisations,
  rankHistory,
  user as userTable,
} from '../../src/infrastructure/database/schema/index.js';
import { EMAIL_SERVICE, type EmailService } from '../../src/infrastructure/email/email.types.js';
import { GradingGuestService } from '../../src/modules/grading-events/grading-guest.service.js';
import { buildTestApp, hasDatabase } from '../helpers/app-factory.js';

/**
 * Guest enrolment through a grading's shared link
 * (plan 2026-12-19-guest-grading-enrolment), against the real app and
 * database: the link, the public form and its checks, confirming, the
 * examiners' approval (and nobody else's), reporting a guest's result with
 * the result mail and the federation report, withdrawing, attaching the
 * grading to a later account, and erasing contact details.
 *
 *   NF (national, organises the grading) ── clubA, clubB
 *   NF2 (national)                        ── clubC (outside the scope)
 */

const PASSWORD = 'guest-grading-e2e-password-123';
const ORIGIN = (process.env.WEB_ORIGIN ?? 'http://localhost:5173').split(',')[0]!.trim();
const PEOPLE = ['nfAdmin', 'examiner', 'studA', 'sysadmin'] as const;
type Person = (typeof PEOPLE)[number];

const today = () => new Date().toISOString().slice(0, 10);

describe.skipIf(!hasDatabase())('Guest grading enrolment (integration)', () => {
  let app: NestExpressApplication;
  let close: () => Promise<void>;
  let db: DrizzleDb;
  let email: EmailService;
  const stamp = Date.now();
  const userIds: string[] = [];
  const orgIds: string[] = [];
  const rankIds: string[] = [];
  let systemId: string;
  let createdSystem = false;
  const agents = {} as Record<Person, request.Agent>;
  const ids = {} as Record<Person, string>;
  const org = {} as Record<'int' | 'nf' | 'nf2' | 'clubA' | 'clubB' | 'clubC', string>;
  let kyu3: string;
  let kyu2: string;
  let eventId: string;
  let linkToken: string;
  const guestEmail = `guest-${stamp}@example.com`;

  const setFlags = (enabled: boolean) =>
    Promise.all(
      (['grading-events', 'guest-grading-enrolment'] as const).map((code) =>
        db
          .insert(featureFlag)
          .values({ code, enabled })
          .onConflictDoUpdate({ target: featureFlag.code, set: { enabled } }),
      ),
    );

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
        shortCode: `Q${key}${stamp}`,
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
        systemId,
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

  const form = () => `/api/grading-guest/form/${linkToken}`;
  const guest = (extra: Record<string, unknown> = {}) => ({
    firstName: 'Aiko',
    lastName: 'Tanaka',
    birthDate: '2010-05-17',
    sex: 'F',
    clubId: org.clubA,
    heldRankId: kyu3,
    rankId: kyu2,
    email: guestEmail,
    locale: 'sv',
    privacyVersionId: null,
    ...extra,
  });
  /** The tokens of the last confirmation mail to `to`. */
  const confirmTokens = (spy: ReturnType<typeof vi.spyOn>, to: string) => {
    const call = [...spy.mock.calls].reverse().find(([args]) => (args as { to: string }).to === to);
    const args = call![0] as { confirmUrl: string; manageUrl: string };
    return {
      confirm: new URL(args.confirmUrl).searchParams.get('token')!,
      manage: args.manageUrl.split('/').pop()!,
    };
  };

  beforeAll(async () => {
    ({ app, close } = await buildTestApp());
    db = app.get<DrizzleDb>(DRIZZLE);
    email = app.get<EmailService>(EMAIL_SERVICE);

    await addOrg('int', 'international_federation', null);
    await addOrg('nf', 'national_federation', org.int);
    await addOrg('nf2', 'national_federation', org.int);
    await addOrg('clubA', 'club', org.nf);
    await addOrg('clubB', 'club', org.nf);
    await addOrg('clubC', 'club', org.nf2);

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
    kyu3 = await rank(3, `3 kyu ${stamp}`);
    kyu2 = await rank(2, `2 kyu ${stamp}`);
    await db.update(beltRanks).set({ nextRankId: kyu2 }).where(eq(beltRanks.id, kyu3));

    for (const name of PEOPLE) {
      const created = await app.get<Auth>(BETTER_AUTH).api.signUpEmail({
        body: { email: `guestgr-${name}-${stamp}@example.com`, password: PASSWORD, name },
      });
      userIds.push(created.user.id);
      ids[name] = created.user.id;
    }
    await db.update(userTable).set({ role: 'sysadmin' }).where(eq(userTable.id, ids.sysadmin));
    await db.insert(organisationMembership).values([
      { userId: ids.nfAdmin, organisationId: org.nf, role: 'orgadmin' },
      { userId: ids.studA, organisationId: org.clubA, role: 'student' },
      { userId: ids.examiner, organisationId: org.clubB, role: 'student' },
    ]);
    for (const name of PEOPLE) {
      agents[name] = request.agent(app.getHttpServer());
      const res = await agents[name]
        .post('/api/auth/sign-in/email')
        .set('Origin', ORIGIN)
        .send({ email: `guestgr-${name}-${stamp}@example.com`, password: PASSWORD });
      if (res.status !== 200) throw new Error(`sign-in ${name}: ${res.status}`);
    }

    // A grading today, organised by NF, examined by `examiner` (appointed up to 2 kyu).
    const [event] = await db
      .insert(gradingEvents)
      .values({ organisationId: org.nf, date: today(), status: 'published', title: 'Guest test' })
      .returning({ id: gradingEvents.id });
    eventId = event!.id;
    await db.insert(gradingEventRanks).values([
      { eventId, rankId: kyu3 },
      { eventId, rankId: kyu2 },
    ]);
    await db
      .insert(gradingExaminers)
      .values({ organisationId: org.nf, userId: ids.examiner, maxRankId: kyu2 });
    await db.insert(gradingEventExaminers).values({ eventId, userId: ids.examiner, isHead: true });
  });

  afterAll(async () => {
    await setFlags(false);
    await db.delete(gradingGuestApplications).where(eq(gradingGuestApplications.eventId, eventId));
    await db.delete(rankHistory).where(eq(rankHistory.eventId, eventId));
    await db.delete(gradingEnrolments).where(eq(gradingEnrolments.eventId, eventId));
    await db.delete(gradingEvents).where(eq(gradingEvents.id, eventId));
    await db.delete(gradingExaminers).where(inArray(gradingExaminers.organisationId, orgIds));
    await db.update(beltRanks).set({ nextRankId: null }).where(inArray(beltRanks.id, rankIds));
    await db.delete(beltRanks).where(inArray(beltRanks.id, rankIds));
    if (createdSystem) await db.delete(beltSystems).where(eq(beltSystems.id, systemId));
    await db.delete(userTable).where(inArray(userTable.id, userIds));
    for (const id of orgIds) await db.delete(organisations).where(eq(organisations.id, id));
    await close();
  });

  it('answers 404 while the flag is off', async () => {
    await setFlags(false);
    await request(app.getHttpServer()).get('/api/grading-guest/form/anything').expect(404);
    await setFlags(true);
  });

  it('lets the organisers turn the link on, and shows the form to anyone with it', async () => {
    // A student has no update on the event; the examiner is no organiser.
    await agents.studA.put(`/api/grading-events/${eventId}/guest-link`).expect(403);
    await agents.examiner.put(`/api/grading-events/${eventId}/guest-link`).expect(403);
    linkToken = GradingGuestLinkSchema.parse(
      (await agents.nfAdmin.put(`/api/grading-events/${eventId}/guest-link`).expect(200)).body,
    ).token!;
    expect(linkToken.length).toBeGreaterThan(30);

    const view = GradingGuestFormSchema.parse(
      (await request(app.getHttpServer()).get(`${form()}?locale=sv`).expect(200)).body,
    );
    expect(view.event).toMatchObject({ id: eventId, title: 'Guest test', date: today() });
    expect(view.ranks.map((r) => r.id).sort()).toEqual([kyu2, kyu3].sort());
    expect(view.ladder.map((r) => r.id)).toEqual(expect.arrayContaining([kyu3, kyu2]));
    // The clubs in the grading's scope, not NF2's.
    expect(view.clubs.map((c) => c.id).sort()).toEqual([org.clubA, org.clubB].sort());
    await request(app.getHttpServer()).get('/api/grading-guest/form/not-a-link').expect(404);

    // The organiser sees the link on the event; the examiner does not.
    const asAdmin = GradingEventDetailSchema.parse(
      (await agents.nfAdmin.get(`/api/grading-events/${eventId}`).expect(200)).body,
    );
    expect(asAdmin.guestLinkToken).toBe(linkToken);
    const asExaminer = GradingEventDetailSchema.parse(
      (await agents.examiner.get(`/api/grading-events/${eventId}`).expect(200)).body,
    );
    expect(asExaminer.guestLinkToken).toBeNull();
  });

  it('checks age, rank, club and answers the same for an address that already applied', async () => {
    const server = () => request(app.getHttpServer());
    const code = async (body: Record<string, unknown>, status: number) =>
      (await server().post(form()).send(guest(body)).expect(status)).body.error.code;
    expect(await code({ birthDate: `${new Date().getUTCFullYear() - 10}-01-01` }, 400)).toBe(
      'TOO_YOUNG',
    );
    expect(await code({ clubId: org.clubC }, 403)).toBe('NOT_IN_GRADING_SCOPE');
    expect(await code({ heldRankId: kyu2, rankId: kyu3 }, 409)).toBe('RANK_ALREADY_HELD');

    const spy = vi.spyOn(email, 'sendGuestEnrolmentConfirm');
    await server().post(form()).send(guest()).expect(202);
    await server()
      .post(form())
      .send(guest({ email: guestEmail.toUpperCase() }))
      .expect(202);
    expect(spy.mock.calls.filter(([a]) => a.to === guestEmail)).toHaveLength(1);
    spy.mockRestore();
  });

  it('lets only the event’s examiners see and decide confirmed applications', async () => {
    const spy = vi.spyOn(email, 'sendGuestEnrolmentConfirm');
    const second = `second-${stamp}@example.com`;
    await request(app.getHttpServer())
      .post(form())
      .send(guest({ email: second, firstName: 'Bo' }))
      .expect(202);
    const tokens = confirmTokens(spy, second);
    spy.mockRestore();

    // Unconfirmed: not listed.
    const listed = async () =>
      z
        .array(GradingGuestApplicationSchema)
        .parse(
          (
            await agents.examiner
              .get(`/api/grading-events/${eventId}/guest-applications`)
              .expect(200)
          ).body,
        );
    expect((await listed()).some((a) => a.firstName === 'Bo')).toBe(false);

    await request(app.getHttpServer())
      .post('/api/grading-guest/confirm')
      .send({ token: 'x'.repeat(40) })
      .expect(404);
    const view = GradingGuestApplicationViewSchema.parse(
      (
        await request(app.getHttpServer())
          .post('/api/grading-guest/confirm')
          .send({ token: tokens.confirm })
          .expect(200)
      ).body,
    );
    expect(view).toMatchObject({ status: 'pending', firstName: 'Bo', canWithdraw: false });
    const bo = (await listed()).find((a) => a.firstName === 'Bo')!;
    expect(bo).toMatchObject({ status: 'pending', club: { id: org.clubA }, email: second });

    // Decision 5: the organiser and sysadmin do not decide (they are no examiners).
    await agents.nfAdmin.get(`/api/grading-events/${eventId}/guest-applications`).expect(404);
    await agents.sysadmin
      .post(`/api/grading-events/${eventId}/guest-applications/${bo.id}/approve`)
      .expect(404);

    const decision = vi.spyOn(email, 'sendGuestEnrolmentDecision');
    const declined = GradingGuestApplicationSchema.parse(
      (
        await agents.examiner
          .post(`/api/grading-events/${eventId}/guest-applications/${bo.id}/decline`)
          .expect(200)
      ).body,
    );
    expect(declined).toMatchObject({ status: 'declined', enrolmentId: null });
    expect(decision.mock.calls[0]![0]).toMatchObject({ to: second, approved: false });
    decision.mockRestore();
    await agents.examiner
      .post(`/api/grading-events/${eventId}/guest-applications/${bo.id}/approve`)
      .expect(409);
  });

  it('approves a guest onto the list, reports and mails the pass, and reports it to the federation', async () => {
    const spy = vi.spyOn(email, 'sendGuestEnrolmentConfirm');
    await request(app.getHttpServer())
      .post(form())
      .send(guest({ email: `x-${guestEmail}` }))
      .expect(202);
    spy.mockRestore();
    // The first application (Aiko) is still unconfirmed: confirm it through its row.
    const [aikoRow] = await db
      .select()
      .from(gradingGuestApplications)
      .where(
        and(
          eq(gradingGuestApplications.eventId, eventId),
          eq(gradingGuestApplications.email, guestEmail),
        ),
      );
    await db
      .update(gradingGuestApplications)
      .set({ status: 'pending', confirmedAt: new Date() })
      .where(eq(gradingGuestApplications.id, aikoRow!.id));

    const pending = GradingEventDetailSchema.parse(
      (await agents.nfAdmin.get(`/api/grading-events/${eventId}`).expect(200)).body,
    );
    expect(pending.pendingGuestApplications).toBe(1);

    const approved = GradingGuestApplicationSchema.parse(
      (
        await agents.examiner
          .post(`/api/grading-events/${eventId}/guest-applications/${aikoRow!.id}/approve`)
          .expect(200)
      ).body,
    );
    expect(approved.status).toBe('approved');
    const detail = GradingEventDetailSchema.parse(
      (await agents.examiner.get(`/api/grading-events/${eventId}`).expect(200)).body,
    );
    const enrolment = detail.enrolments.find((e) => e.id === approved.enrolmentId)!;
    expect(enrolment).toMatchObject({
      isGuest: true,
      userId: null,
      userName: 'Aiko Tanaka',
      club: { nameEn: `clubA ${stamp}` },
      rank: { id: kyu2 },
      canReport: true,
    });

    const result = vi.spyOn(email, 'sendGuestGradingResult');
    // A fail is not mailed (decision 6).
    await agents.examiner
      .put(`/api/grading-enrolments/${enrolment.id}/result`)
      .send({ result: 'fail' })
      .expect(200);
    expect(result).not.toHaveBeenCalled();
    await agents.examiner
      .put(`/api/grading-enrolments/${enrolment.id}/result`)
      .send({ result: 'pass', score: 84 })
      .expect(200);
    expect(result.mock.calls[0]![0]).toMatchObject({
      to: guestEmail,
      locale: 'sv',
      score: 84,
      corrected: false,
    });
    // Corrected again (a different score): mailed as a correction, the snapshot kept.
    await agents.examiner
      .put(`/api/grading-enrolments/${enrolment.id}/result`)
      .send({ result: 'pass', score: 86 })
      .expect(200);
    expect(result.mock.calls[1]![0]).toMatchObject({ score: 86, corrected: true });
    result.mockRestore();

    const rows = z
      .array(GradingReportRowSchema)
      .parse(
        (
          await agents.nfAdmin
            .get(`/api/grading-results?organisationId=${org.nf}&from=${today()}&to=${today()}`)
            .expect(200)
        ).body,
      );
    expect(rows.find((r) => r.enrolmentId === enrolment.id)).toMatchObject({
      firstName: 'Aiko',
      lastName: 'Tanaka',
      dateOfBirth: '2010-05-17',
      sex: 'F',
      appliedGrade: '3 Kyu',
      score: 86,
      resultGrade: '2 Kyu',
      club: `clubA ${stamp}`,
    });
  });

  it('lets the guest withdraw before the grading day only', async () => {
    const spy = vi.spyOn(email, 'sendGuestEnrolmentConfirm');
    const third = `third-${stamp}@example.com`;
    await request(app.getHttpServer())
      .post(form())
      .send(guest({ email: third }))
      .expect(202);
    const tokens = confirmTokens(spy, third);
    spy.mockRestore();
    // The grading is today: too late to withdraw.
    const view = GradingGuestApplicationViewSchema.parse(
      (
        await request(app.getHttpServer())
          .get(`/api/grading-guest/manage/${tokens.manage}`)
          .expect(200)
      ).body,
    );
    expect(view).toMatchObject({ status: 'unconfirmed', canWithdraw: false });
    await request(app.getHttpServer())
      .delete(`/api/grading-guest/manage/${tokens.manage}`)
      .expect(409);
  });

  it('attaches the guest grading to an account with the same verified email', async () => {
    const created = await app.get<Auth>(BETTER_AUTH).api.signUpEmail({
      body: { email: guestEmail, password: PASSWORD, name: 'Aiko Tanaka' },
    });
    userIds.push(created.user.id);
    const aiko = request.agent(app.getHttpServer());
    await aiko
      .post('/api/auth/sign-in/email')
      .set('Origin', ORIGIN)
      .send({ email: guestEmail, password: PASSWORD })
      .expect(200);
    // Not verified yet: nothing to attach, and attaching is refused.
    expect((await aiko.get('/api/me/guest-gradings').expect(200)).body).toEqual([]);

    await db
      .update(userTable)
      .set({ emailVerified: true })
      .where(eq(userTable.id, created.user.id));
    const verified = request.agent(app.getHttpServer());
    await verified
      .post('/api/auth/sign-in/email')
      .set('Origin', ORIGIN)
      .send({ email: guestEmail, password: PASSWORD })
      .expect(200);
    const claims = z
      .array(GuestGradingClaimSchema)
      .parse((await verified.get('/api/me/guest-gradings').expect(200)).body);
    expect(claims).toHaveLength(1);
    expect(claims[0]).toMatchObject({ rank: { id: kyu2 }, result: 'pass', passed: true });
    // Somebody else cannot attach it.
    await agents.studA.post(`/api/me/guest-gradings/${claims[0]!.applicationId}/claim`).expect(403);

    await verified.post(`/api/me/guest-gradings/${claims[0]!.applicationId}/claim`).expect(204);
    const history = await db
      .select()
      .from(rankHistory)
      .where(eq(rankHistory.userId, created.user.id));
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      rankId: kyu2,
      eventId,
      verified: true,
      verifiedByUserId: ids.examiner,
    });
    const [attached] = await db
      .select({ userId: gradingEnrolments.userId })
      .from(gradingEnrolments)
      .innerJoin(
        gradingGuestApplications,
        eq(gradingGuestApplications.enrolmentId, gradingEnrolments.id),
      )
      .where(eq(gradingGuestApplications.id, claims[0]!.applicationId));
    expect(attached!.userId).toBe(created.user.id);
    expect((await verified.get('/api/me/guest-gradings').expect(200)).body).toEqual([]);
  });

  it('erases the contact details 12 months after the grading', async () => {
    const service = app.get(GradingGuestService);
    const inAYear = new Date(Date.now() + 367 * 86_400_000);
    await service.eraseExpired(inAYear);
    const rows = await db
      .select({ email: gradingGuestApplications.email, status: gradingGuestApplications.status })
      .from(gradingGuestApplications)
      .where(eq(gradingGuestApplications.eventId, eventId));
    // Unconfirmed applications are removed once their link expired; the rest keep no address.
    expect(rows.every((r) => r.email === null)).toBe(true);
    expect(rows.some((r) => r.status === 'unconfirmed')).toBe(false);
  });
});
