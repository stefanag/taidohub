import { request, type APIRequestContext, type APIResponse } from '@playwright/test';
import {
  GradingRequirementsSchema,
  RequirementSetSchema,
  type GradingRequirements,
  type RequirementSet,
} from '@repo/contracts/grading-requirements';
import { BeltRankSchema, type BeltRank } from '@repo/contracts/ranks';
import {
  RankRequirementsRoutes,
  RequirementSetsRoutes,
  BeltRanksRoutes,
} from '@repo/contracts/routes';
import { z } from 'zod';

import { API_URL, BASE_URL } from './env.js';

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
      extraHTTPHeaders: { Origin: new URL(BASE_URL).origin },
    });
    return new Api(ctx);
  }

  async dispose(): Promise<void> {
    await this.ctx.dispose();
  }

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
}

async function ok(pending: Promise<APIResponse>): Promise<unknown> {
  const res = await pending;
  if (!res.ok()) {
    throw new Error(`${res.url()} → ${res.status()}: ${await res.text()}`);
  }
  return res.status() === 204 ? null : res.json();
}
