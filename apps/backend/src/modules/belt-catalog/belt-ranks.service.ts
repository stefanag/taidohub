import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BeltRanksRoutes, PublicRoutes } from '@repo/contracts/routes';

import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import {
  type DbBeltRank,
  type DbNewBeltRank,
} from '../../infrastructure/database/schema/index.js';
import { RankRequirementsService } from '../grading-requirements/rank-requirements.service.js';
import { RequirementSetsService } from '../grading-requirements/requirement-sets.service.js';

import { checkBeltImage } from './belt-image.js';
import { BeltRankPatch, BeltRanksRepository } from './belt-ranks.repository.js';
import { LookupTableService } from './lookup-table.service.js';


import type {
  BeltRank,
  CreateBeltRankInput,
  PublicRankResponse,
  UpdateBeltRankInput,
} from '@repo/contracts/ranks';

/**
 * CRUD for `belt_ranks` — the bespoke member of the belt-catalog
 * lookup family. Chunk 3.5 left BeltRanks out of the
 * {@link LookupTableService} migration because of three checks the
 * base doesn't model (level collision, slug refine, nextRankId cycle)
 * plus a hydrated `findPublicBySlug`. Chunk 5.2 brings it in: the
 * CRUD plumbing inherits from the base; the bespoke checks live in
 * overridden `create()` / `update()`; the hydrated public lookup
 * stays as a subclass-only method.
 *
 * # Method classification
 *
 *   - `list`, `findByKey`, `delete`            — inherited from base
 *   - `findById(id)`                           — thin alias, preserves the spec surface
 *   - `create(input, _actor?)`                 — override, bespoke checks → super.create
 *   - `update(id, input, _actor?)`             — override, bespoke checks → super.update
 *   - `findPublicBySlug(slug)`                 — subclass-only, hydrated read
 *   - `toApi`, `inputToInsertValues`,
 *     `inputToPatch`, `assertCanDelete`        — abstract hooks the base requires
 *   - `lookupByKey` override                   — routes through `repo.findById`
 *     directly so existing spec mocks (which target `findById`)
 *     continue to work without adding a `findByKey` stub. Same
 *     trick as {@link BeltSystemsService}.
 */
@Injectable()
export class BeltRanksService extends LookupTableService<
  string,
  DbBeltRank,
  BeltRank,
  CreateBeltRankInput,
  UpdateBeltRankInput,
  DbNewBeltRank,
  BeltRankPatch
> {
  protected readonly entityLabel = 'Rank';

  constructor(
    protected readonly repo: BeltRanksRepository,
    private readonly rankRequirements: RankRequirementsService,
    private readonly requirementSets: RequirementSetsService,
  ) {
    super();
  }

  findById(id: string): Promise<BeltRank> {
    return this.findByKey(id);
  }

  protected override async lookupByKey(key: string) {
    return this.repo.findById(key);
  }

  override async create(
    input: CreateBeltRankInput,
    _actor?: AuthenticatedUser,
  ): Promise<BeltRank> {
    // Service-layer defence in depth (the Zod refine already covers
    // the slug-required-when-publiclyVisible rule, but we keep the
    // check here so a misconfigured caller still gets a 400).
    if (input.publiclyVisible && (!input.slug || input.slug.length === 0)) {
      throw new BadRequestException({
        error: { code: 'SLUG_REQUIRED', message: 'Slug is required when publicly visible.' },
      });
    }
    const orgId = input.organisationId ?? null;
    const collision = await this.repo.findBySystemAndLevel(orgId, input.systemId, input.level);
    if (collision) {
      throw new ConflictException({
        error: {
          code: 'LEVEL_TAKEN',
          message: `Level ${input.level} is already used in this system.`,
          params: { level: input.level },
        },
      });
    }
    return super.create(input);
  }

  override async update(
    id: string,
    input: UpdateBeltRankInput,
    _actor?: AuthenticatedUser,
  ): Promise<BeltRank> {
    const existing = await this.repo.findById(id);
    if (!existing) {
      throw new NotFoundException({
        error: { code: 'NOT_FOUND', message: `Rank ${id} not found.` },
      });
    }

    if ('nextRankId' in input && input.nextRankId === id) {
      throw new BadRequestException({
        error: {
          code: 'RANK_SELF_REFERENCE',
          message: 'A rank cannot point to itself as nextRankId.',
        },
      });
    }

    const effectivePublic = 'publiclyVisible' in input
      ? input.publiclyVisible
      : existing.publiclyVisible;
    const effectiveSlug = 'slug' in input ? input.slug : existing.slug;
    if (effectivePublic && (!effectiveSlug || effectiveSlug.length === 0)) {
      throw new BadRequestException({
        error: { code: 'SLUG_REQUIRED', message: 'Slug is required when publicly visible.' },
      });
    }

    if ('systemId' in input || 'level' in input || 'organisationId' in input) {
      const orgId =
        'organisationId' in input ? input.organisationId ?? null : existing.organisationId;
      const sysId = 'systemId' in input ? input.systemId! : existing.systemId;
      const lvl = 'level' in input ? input.level! : existing.level;
      const collision = await this.repo.findBySystemAndLevel(orgId, sysId, lvl);
      if (collision && collision.id !== id) {
        throw new ConflictException({
          error: {
            code: 'LEVEL_TAKEN',
            message: `Level ${lvl} is already used in this system.`,
            params: { level: lvl },
          },
        });
      }
    }

    return super.update(id, input);
  }

  async findPublicBySlug(slug: string): Promise<PublicRankResponse> {
    const row = await this.repo.findPublicBySlug(slug);
    if (!row) {
      throw new NotFoundException({
        error: { code: 'NOT_FOUND', message: `Rank with slug "${slug}" not found.` },
      });
    }
    const { systemCode, systemNameEn, systemNameSv, systemNameFi, orgShortCode, orgNameEn, orgNameSv, orgNameFi, ...rankRow } = row;
    const rank = this.toApi(rankRow);
    return {
      rank: {
        ...rank,
        // The public page can't use the signed-in route for the picture.
        imageUrl: rank.imageUrl && row.slug ? imageUrl(PublicRoutes.rankImageBySlug(row.slug), row.imageUpdatedAt) : null,
      },
      system: {
        id: row.systemId,
        code: systemCode,
        nameEn: systemNameEn,
        nameSv: systemNameSv,
        nameFi: systemNameFi,
      },
      organisation: row.organisationId
        ? {
            id: row.organisationId,
            shortCode: orgShortCode!,
            nameEn: orgNameEn!,
            nameSv: orgNameSv!,
            nameFi: orgNameFi!,
          }
        : null,
      ...(await this.resolvePublicRequirements(row.id, row.organisationId)),
    };
  }

  /**
   * Resolves the `GradingRequirements` projection for the rank's own
   * organisation's active `RequirementSet` — no ancestor walk, no fallback
   * to the global default set. A public rank page shows only what its own
   * organisation (or, for global ranks, the platform) has actively
   * configured; `null` here just means "not configured yet", which the
   * frontend treats as "omit the requirements section" rather than an error.
   *
   * That "not configured" case covers two situations: no active set at all
   * for this org, OR an active set exists but this specific rank has no
   * requirements row in it yet. `RankRequirementsService.resolveForSetOrNull`
   * returns `null` for the latter (rather than the truthy empty-shell object
   * `fetchForScope` returns) so both collapse to the same `null` contract here.
   */
  private async resolvePublicRequirements(
    rankId: string,
    organisationId: string | null,
  ): Promise<Pick<PublicRankResponse, 'requirements' | 'ageVariants'>> {
    const activeSet = await this.requirementSets.findActiveByOrg(organisationId);
    if (!activeSet) return { requirements: null, ageVariants: [] };
    const requirements = await this.rankRequirements.resolveForSetOrNull(rankId, activeSet.id);
    // Age variants (kyu and dan): every group is shown, since there is no student to pick for.
    const ageVariants = requirements ? await this.rankRequirements.ageVariantsForSet(rankId, activeSet.id) : [];
    return { requirements, ageVariants };
  }

  protected toApi(row: DbBeltRank): BeltRank {
    return {
      id: row.id,
      organisationId: row.organisationId,
      systemId: row.systemId,
      level: row.level,
      sortOrder: row.sortOrder,
      nameJa: row.nameJa,
      nameRomaji: row.nameRomaji,
      nameEn: row.nameEn,
      nameSv: row.nameSv,
      nameFi: row.nameFi,
      beltColor: row.beltColor,
      visuals: row.visuals as BeltRank['visuals'],
      imageUrl: imageUrl(BeltRanksRoutes.image(row.id), row.imageUpdatedAt),
      descriptionEn: row.descriptionEn,
      descriptionSv: row.descriptionSv,
      descriptionFi: row.descriptionFi,
      publiclyVisible: row.publiclyVisible,
      slug: row.slug,
      minAge: row.minAge,
      nextRankId: row.nextRankId,
      defaultProtocolForm: row.defaultProtocolForm ?? null,
      twoStepAllowed: row.twoStepAllowed ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  protected inputToInsertValues(input: CreateBeltRankInput): DbNewBeltRank {
    return {
      organisationId: input.organisationId ?? null,
      systemId: input.systemId,
      level: input.level,
      sortOrder: input.sortOrder ?? 0,
      nameJa: input.nameJa ?? null,
      nameRomaji: input.nameRomaji,
      nameEn: input.nameEn ?? '',
      nameSv: input.nameSv ?? '',
      nameFi: input.nameFi ?? '',
      beltColor: input.beltColor,
      visuals: input.visuals,
      descriptionEn: input.descriptionEn ?? null,
      descriptionSv: input.descriptionSv ?? null,
      descriptionFi: input.descriptionFi ?? null,
      publiclyVisible: input.publiclyVisible ?? false,
      slug: input.slug ?? null,
      minAge: input.minAge ?? null,
      nextRankId: input.nextRankId ?? null,
      defaultProtocolForm: input.defaultProtocolForm ?? null,
      twoStepAllowed: input.twoStepAllowed ?? null,
    };
  }

  protected inputToPatch(input: UpdateBeltRankInput): BeltRankPatch {
    const patch: BeltRankPatch = {};
    if ('organisationId' in input) patch.organisationId = input.organisationId ?? null;
    if ('systemId' in input) patch.systemId = input.systemId!;
    if ('level' in input) patch.level = input.level!;
    if ('sortOrder' in input) patch.sortOrder = input.sortOrder!;
    if ('nameJa' in input) patch.nameJa = input.nameJa ?? null;
    if ('nameRomaji' in input) patch.nameRomaji = input.nameRomaji!;
    if ('nameEn' in input) patch.nameEn = input.nameEn!;
    if ('nameSv' in input) patch.nameSv = input.nameSv!;
    if ('nameFi' in input) patch.nameFi = input.nameFi!;
    if ('beltColor' in input) patch.beltColor = input.beltColor!;
    if ('visuals' in input) patch.visuals = input.visuals!;
    if ('descriptionEn' in input) patch.descriptionEn = input.descriptionEn ?? null;
    if ('descriptionSv' in input) patch.descriptionSv = input.descriptionSv ?? null;
    if ('descriptionFi' in input) patch.descriptionFi = input.descriptionFi ?? null;
    if ('publiclyVisible' in input) patch.publiclyVisible = input.publiclyVisible!;
    if ('slug' in input) patch.slug = input.slug ?? null;
    if ('minAge' in input) patch.minAge = input.minAge ?? null;
    if ('nextRankId' in input) patch.nextRankId = input.nextRankId ?? null;
    if ('defaultProtocolForm' in input) patch.defaultProtocolForm = input.defaultProtocolForm ?? null;
    if ('twoStepAllowed' in input) patch.twoStepAllowed = input.twoStepAllowed ?? null;
    return patch;
  }

  /** Sets or replaces the rank's picture (sysadmin; the controller gates it). */
  async setImage(id: string, contentType: string | undefined, body: unknown): Promise<BeltRank> {
    const data = Buffer.isBuffer(body) ? body : null;
    const refusal = data
      ? checkBeltImage(contentType ?? '', data)
      : 'Send the picture itself as the request body, with its type as Content-Type.';
    if (refusal) {
      throw new BadRequestException({ error: { code: 'BELT_IMAGE_INVALID', message: refusal } });
    }
    const row = await this.repo.setImage(id, (contentType ?? '').split(';')[0]!.trim().toLowerCase(), data!);
    if (!row) throw this.rankNotFound(id);
    return this.toApi(row);
  }

  /** Removes the rank's picture. */
  async removeImage(id: string): Promise<BeltRank> {
    const row = await this.repo.deleteImage(id);
    if (!row) throw this.rankNotFound(id);
    return this.toApi(row);
  }

  /** The rank's picture, for any signed-in user. */
  async getImage(id: string): Promise<{ contentType: string; data: Buffer }> {
    const image = await this.repo.findImage(id);
    if (!image) {
      throw new NotFoundException({
        error: { code: 'NOT_FOUND', message: `Rank ${id} has no picture.` },
      });
    }
    return image;
  }

  /** The picture of a publicly visible rank, by its slug. */
  async getPublicImage(slug: string): Promise<{ contentType: string; data: Buffer }> {
    const image = await this.repo.findPublicImage(slug);
    if (!image) {
      throw new NotFoundException({
        error: { code: 'NOT_FOUND', message: `No picture for rank "${slug}".` },
      });
    }
    return image;
  }

  private rankNotFound(id: string): NotFoundException {
    return new NotFoundException({ error: { code: 'NOT_FOUND', message: `Rank ${id} not found.` } });
  }

  /**
   * RANK_IN_USE delete guard.
   * v1 covers three of the four reference types: `rank_history.rank_id`,
   * `belt_ranks.next_rank_id`, and `shogo_titles.min_rank_id`. The fourth —
   * `user_profile.current_rank_id` — is deferred until followup D4 ships
   * that column; the repo helper returns 0 unconditionally until then.
   */
  protected async assertCanDelete(existing: DbBeltRank): Promise<void> {
    const [history, pointers, shogos] = await Promise.all([
      this.repo.countHistoryUsingRank(existing.id),
      this.repo.countNextRankPointers(existing.id),
      this.repo.countShogosUsingRank(existing.id),
    ]);
    if (history + pointers + shogos > 0) {
      throw new ConflictException({
        error: {
          code: 'RANK_IN_USE',
          message: `Cannot delete: ${history} history row(s), ${pointers} next-rank pointer(s), ${shogos} shogo title(s) still reference this rank.`,
          params: { history, pointers, shogos },
        },
      });
    }
  }
}

/** A picture's URL, versioned by when it changed so it can be cached for good. */
function imageUrl(path: string, updatedAt: Date | null): string | null {
  return updatedAt ? `${path}?v=${updatedAt.getTime()}` : null;
}
