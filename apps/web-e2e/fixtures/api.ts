import { request, type APIRequestContext, type APIResponse } from '@playwright/test';
import { ClubJoinRequestSchema, type ClubJoinRequest } from '@repo/contracts/club-join-requests';
import { FeatureFlagSchema, type FeatureFlagCode } from '@repo/contracts/feature-flags';
import {
  GradingEventDetailSchema,
  GradingEventOrganiserOptionSchema,
  GradingExaminerAppointmentSchema,
  type GradingEventDetail,
  type GradingEventOrganiserOption,
  type GradingExaminerAppointment,
  type SaveGradingEventInput,
} from '@repo/contracts/grading-events';
import {
  GradingProtocolsResponseSchema,
  type GradingProtocolsResponse,
} from '@repo/contracts/grading-protocols';
import {
  GradingRequirementsSchema,
  RequirementSetSchema,
  type GradingRequirements,
  type RequirementSet,
} from '@repo/contracts/grading-requirements';
import { ApplicableLegalTextsSchema, LegalDocumentSchema } from '@repo/contracts/legal-documents';
import {
  OrganisationMembershipSchema,
  type MembershipRole,
  type OrganisationMembership,
} from '@repo/contracts/memberships';
import { OrganisationSchema, type Organisation } from '@repo/contracts/organisations';
import { BeltRankSchema, type BeltRank } from '@repo/contracts/ranks';
import {
  AccountRoutes,
  BeltRanksRoutes,
  BeltSystemsRoutes,
  ClubJoinRequestRoutes,
  GradingEventRoutes,
  GradingExaminerRoutes,
  GradingProtocolRoutes,
  LegalRoutes,
  MembershipsRoutes,
  OrganisationsRoutes,
  RankRequirementsRoutes,
  RequirementSetsRoutes,
  ShogoTitlesRoutes,
  UsersRoutes,
} from '@repo/contracts/routes';
import { ShogoTitleSchema, type ShogoTitle } from '@repo/contracts/shogo-titles';
import { AddUserResponseSchema, type User } from '@repo/contracts/users';
import { z } from 'zod';

import { API_URL, BASE_URL } from './env.js';

const ORIGIN = new URL(BASE_URL).origin;

type StorageState = Awaited<ReturnType<APIRequestContext['storageState']>>;

/**
 * A typed client for arranging test data through the real API, signed in with
 * a role's saved browser state. Every response is parsed with the matching
 * `@repo/contracts` schema, as the frontend does.
 */
export class Api {
  private constructor(private readonly ctx: APIRequestContext) {}

  static async as(storageStatePath: string): Promise<Api> {
    const ctx = await request.newContext({
      baseURL: API_URL,
      storageState: storageStatePath,
      // better-auth and the CSRF check only accept requests from the app's origin.
      extraHTTPHeaders: { Origin: ORIGIN },
    });
    return new Api(ctx);
  }

  async dispose(): Promise<void> {
    await this.ctx.dispose();
  }

  // ── Belt catalogue and requirements ──────────────────────────────────────

  async ranks(): Promise<BeltRank[]> {
    return z.array(BeltRankSchema).parse(await ok(this.ctx.get(BeltRanksRoutes.base)));
  }

  /** The global (federation-wide) rank with this English name. */
  async globalRank(nameEn: string): Promise<BeltRank> {
    const rank = (await this.ranks()).find((r) => r.organisationId === null && r.nameEn === nameEn);
    if (!rank) throw new Error(`No global rank named ${nameEn}`);
    return rank;
  }

  /** A rank with this English name in some organisation's own ladder. */
  async organisationRank(nameEn: string): Promise<BeltRank & { organisationId: string }> {
    const rank = (await this.ranks()).find((r) => r.organisationId !== null && r.nameEn === nameEn);
    if (!rank?.organisationId) throw new Error(`No organisation rank named ${nameEn}`);
    return { ...rank, organisationId: rank.organisationId };
  }

  /** A throwaway global belt system with one publicly visible rank; delete it after. */
  async createPublicRank(
    code: string,
    nameRomaji: string,
  ): Promise<{ systemId: string; rank: BeltRank }> {
    const system = (await ok(
      this.ctx.post(BeltSystemsRoutes.base, {
        data: { code, nameEn: nameRomaji, nameSv: nameRomaji, nameFi: nameRomaji },
      }),
    )) as { id: string };
    const rank = BeltRankSchema.parse(
      await ok(
        this.ctx.post(BeltRanksRoutes.base, {
          data: {
            systemId: system.id,
            level: 1,
            nameRomaji,
            nameEn: nameRomaji,
            beltColor: '#FFFFFF',
            visuals: { gradient: 'white' },
            publiclyVisible: true,
            slug: nameRomaji.toLowerCase(),
          },
        }),
      ),
    );
    return { systemId: system.id, rank };
  }

  async deleteRankAndSystem(rankId: string, systemId: string): Promise<void> {
    await ok(this.ctx.delete(BeltRanksRoutes.byId(rankId)));
    await ok(this.ctx.delete(BeltSystemsRoutes.byId(systemId)));
  }

  /**
   * A throwaway shogo title, from the seeded 1st Kyu up. Never "the first
   * global rank": tests run in parallel, and that may be another test's
   * throwaway rank, which the title would then keep from being deleted.
   */
  async createShogoTitle(code: string, name: string): Promise<ShogoTitle> {
    const minRank = await this.globalRank('1st Kyu');
    return ShogoTitleSchema.parse(
      await ok(
        this.ctx.post(ShogoTitlesRoutes.base, {
          data: {
            code,
            nameEn: name,
            nameSv: name,
            nameFi: name,
            nameJa: name,
            minRankId: minRank.id,
            sortOrder: 99,
            visuals: { gradient: 'black', overlayTopHalf: 'magenta' },
          },
        }),
      ),
    );
  }

  /** Deletes a shogo title, and with it its picture. */
  async deleteShogoTitle(code: string): Promise<void> {
    await ok(this.ctx.delete(ShogoTitlesRoutes.byCode(code)));
  }

  async createGlobalRequirementSet(name: string): Promise<RequirementSet> {
    return this.createRequirementSet(name, null);
  }

  async createRequirementSet(name: string, organisationId: string | null): Promise<RequirementSet> {
    const body = { name, organisationId, effectiveDate: '2026-01-01' };
    return RequirementSetSchema.parse(
      await ok(this.ctx.post(RequirementSetsRoutes.base, { data: body })),
    );
  }

  async deleteRequirementSet(id: string): Promise<void> {
    await ok(this.ctx.delete(RequirementSetsRoutes.byId(id)));
  }

  /** Saves an empty base requirement, which a rank needs before it can have age groups. */
  async saveEmptyBaseRequirement(rankId: string, setId: string): Promise<GradingRequirements> {
    return GradingRequirementsSchema.parse(
      await ok(this.ctx.put(RankRequirementsRoutes.byRankId(rankId), { data: { setId } })),
    );
  }

  // ── Organisations, users and memberships ─────────────────────────────────

  async organisations(): Promise<Organisation[]> {
    return z
      .object({ data: z.array(OrganisationSchema) })
      .parse(await ok(this.ctx.get(OrganisationsRoutes.base, { params: { limit: 100 } }))).data;
  }

  async organisationByShortCode(shortCode: string): Promise<Organisation> {
    const org = (await this.organisations()).find((o) => o.shortCode === shortCode);
    if (!org) throw new Error(`No organisation ${shortCode}`);
    return org;
  }

  async createClub(parent: Organisation, shortCode: string, name: string): Promise<Organisation> {
    const body = {
      parentId: parent.id,
      type: 'club',
      shortCode,
      slug: shortCode.toLowerCase(),
      country: parent.country,
      nameEn: name,
      nameSv: name,
      nameFi: name,
      nameJa: null,
      logoUrl: null,
      address: null,
      contactEmail: null,
      headInstructorId: null,
    };
    return OrganisationSchema.parse(
      await ok(this.ctx.post(OrganisationsRoutes.base, { data: body })),
    );
  }

  /**
   * Creates a user and sets their password through the one-time link the API
   * returns, the same path an invitation takes. Returns the user and the
   * signed-in state the set-password call issued.
   */
  async createUserWithPassword(
    email: string,
    name: string,
    password: string,
  ): Promise<{ user: User; storageState: StorageState }> {
    const added = AddUserResponseSchema.parse(
      await ok(this.ctx.post(UsersRoutes.add, { data: { email, name, role: 'user' } })),
    );
    const anon = await request.newContext({
      baseURL: API_URL,
      extraHTTPHeaders: { Origin: ORIGIN },
    });
    try {
      const token = tokenFrom(added.setPasswordUrl);
      // Accept whatever platform texts are published, as the set-password page requires.
      const texts = ApplicableLegalTextsSchema.parse(
        await ok(anon.get(LegalRoutes.invitation, { params: { token, locale: 'en' } })),
      );
      const acknowledgements = texts.documents.map((d) => ({
        versionId: d.versionId,
        locale: d.translation.locale,
      }));
      await ok(
        anon.post(AccountRoutes.setPassword, { data: { token, password, acknowledgements } }),
      );
      return { user: added.user, storageState: await anon.storageState() };
    } finally {
      await anon.dispose();
    }
  }

  async addMembership(
    userId: string,
    organisationId: string,
    role: MembershipRole,
  ): Promise<OrganisationMembership> {
    return OrganisationMembershipSchema.parse(
      await ok(this.ctx.post(MembershipsRoutes.base, { data: { userId, organisationId, role } })),
    );
  }

  async setFeatureFlag(code: FeatureFlagCode, enabled: boolean): Promise<void> {
    FeatureFlagSchema.parse(
      await ok(this.ctx.patch(`/api/admin/feature-flags/${code}`, { data: { enabled } })),
    );
  }

  // ── Legal texts ───────────────────────────────────────────────────────────

  /**
   * Publishes a new version of an organisation's (or the platform's) members'
   * text, creating the document the first time. Safe to repeat against the
   * same database: each call publishes the next version.
   */
  async publishLegalText(
    organisationId: string | null,
    kind: 'terms' | 'privacy',
    title: string,
    text: string,
  ): Promise<void> {
    const owner = organisationId ?? 'platform';
    const existing = z
      .array(LegalDocumentSchema)
      .parse(await ok(this.ctx.get(LegalRoutes.documents, { params: { owner } })))
      .find((d) => d.kind === kind && d.audience === 'members');
    const document =
      existing ??
      LegalDocumentSchema.parse(
        await ok(
          this.ctx.post(LegalRoutes.documents, {
            data: { kind, organisationId, audience: 'members' },
          }),
        ),
      );
    const draft =
      document.draft ??
      LegalDocumentSchema.parse(
        await ok(
          this.ctx.post(LegalRoutes.versions(document.id), {
            data: { authoritativeLocale: 'en', copyFromPublished: false },
          }),
        ),
      ).draft;
    if (!draft) throw new Error('No draft after creating a version');
    const body = { ops: [{ insert: `${text}\n` }] };
    for (const locale of ['en', 'sv', 'fi'] as const) {
      await ok(this.ctx.put(LegalRoutes.translation(draft.id, locale), { data: { title, body } }));
    }
    await ok(this.ctx.post(LegalRoutes.publish(draft.id)));
  }

  // ── Grading events ────────────────────────────────────────────────────────

  async gradingOrganisers(): Promise<GradingEventOrganiserOption[]> {
    return z
      .array(GradingEventOrganiserOptionSchema)
      .parse(await ok(this.ctx.get(GradingEventRoutes.organisers)));
  }

  async appointExaminer(
    organisationId: string,
    userId: string,
    maxRankId: string,
  ): Promise<GradingExaminerAppointment> {
    return GradingExaminerAppointmentSchema.parse(
      await ok(
        this.ctx.post(GradingExaminerRoutes.list, { data: { organisationId, userId, maxRankId } }),
      ),
    );
  }

  async createGradingEvent(input: SaveGradingEventInput): Promise<GradingEventDetail> {
    return GradingEventDetailSchema.parse(
      await ok(this.ctx.post(GradingEventRoutes.list, { data: input })),
    );
  }

  async gradingEvent(eventId: string): Promise<GradingEventDetail> {
    return GradingEventDetailSchema.parse(await ok(this.ctx.get(GradingEventRoutes.one(eventId))));
  }

  /**
   * Cancels a grading, so it stops being anyone's next grading. One with enrolments can't be
   * deleted, only cancelled.
   */
  async cancelGradingEvent(eventId: string): Promise<void> {
    const e = await this.gradingEvent(eventId);
    const input: SaveGradingEventInput = {
      organisationId: e.organisation.id,
      date: e.date,
      startsAt: e.startsAt,
      location: e.location,
      title: e.title,
      notes: e.notes,
      enrolmentClosesOn: e.enrolmentClosesOn,
      status: 'cancelled',
      rankIds: e.ranks.map((r) => r.id),
    };
    await ok(this.ctx.put(GradingEventRoutes.one(eventId), { data: input }));
  }

  async setGradingExaminers(
    eventId: string,
    examiners: { userId: string; isHead: boolean }[],
  ): Promise<GradingEventDetail> {
    return GradingEventDetailSchema.parse(
      await ok(this.ctx.put(GradingEventRoutes.examiners(eventId), { data: { examiners } })),
    );
  }

  async enrolInGrading(eventId: string, userId: string, rankId: string): Promise<void> {
    await ok(this.ctx.post(GradingEventRoutes.enrolments(eventId), { data: { userId, rankId } }));
  }

  /** Starts the caller's grading protocol of an enrolment; returns the protocol's id. */
  async startGradingProtocol(enrolmentId: string, userId: string): Promise<string> {
    const res = GradingProtocolsResponseSchema.parse(
      await ok(this.ctx.post(GradingProtocolRoutes.forEnrolment(enrolmentId))),
    );
    return res.protocols.find((p) => p.examinerUserId === userId)!.id;
  }

  /** The enrolment's protocols the caller may see. */
  async gradingProtocols(enrolmentId: string): Promise<GradingProtocolsResponse> {
    return GradingProtocolsResponseSchema.parse(
      await ok(this.ctx.get(GradingProtocolRoutes.forEnrolment(enrolmentId))),
    );
  }

  /** Marks the caller's protocol done, which locks it. */
  async lockGradingProtocol(protocolId: string): Promise<void> {
    await ok(this.ctx.post(GradingProtocolRoutes.lock(protocolId)));
  }

  async markCheckpoint(protocolId: string, checkpointKey: string): Promise<void> {
    await ok(this.ctx.put(GradingProtocolRoutes.mark(protocolId, checkpointKey), { data: {} }));
  }

  async updateGradingProtocol(protocolId: string, data: { goodPoints?: string }): Promise<void> {
    await ok(this.ctx.patch(GradingProtocolRoutes.one(protocolId), { data }));
  }

  // ── Club join requests ────────────────────────────────────────────────────

  async pendingJoinRequests(): Promise<ClubJoinRequest[]> {
    return z
      .array(ClubJoinRequestSchema)
      .parse(await ok(this.ctx.get(ClubJoinRequestRoutes.pending)));
  }
}

/** The one-time token in a set-password or verification link. */
export function tokenFrom(url: string): string {
  const token = new URL(url, BASE_URL).searchParams.get('token');
  if (!token) throw new Error(`No token in ${url}`);
  return token;
}

async function ok(pending: Promise<APIResponse>): Promise<unknown> {
  const res = await pending;
  if (!res.ok()) {
    throw new Error(`${res.url()} → ${res.status()}: ${await res.text()}`);
  }
  const text = await res.text();
  return text ? (JSON.parse(text) as unknown) : null;
}
