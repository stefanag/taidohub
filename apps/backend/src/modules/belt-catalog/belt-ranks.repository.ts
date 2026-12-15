import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, isNull } from 'drizzle-orm';

import {
  DRIZZLE,
  type DrizzleDb,
  type DrizzleExecutor,
} from '../../infrastructure/database/client.js';
import {
  beltRankImages,
  beltRanks,
  beltSystems,
  organisations,
  rankHistory,
  shogoTitles,
  type DbBeltRank,
  type DbBeltRankImage,
  type DbNewBeltRank,
} from '../../infrastructure/database/schema/index.js';

/** Writeable subset of `belt_ranks` columns. `id`, `createdAt`, `updatedAt` are managed here. */
export type BeltRankPatch = Partial<
  Pick<
    DbBeltRank,
    | 'organisationId'
    | 'systemId'
    | 'level'
    | 'sortOrder'
    | 'nameJa'
    | 'nameRomaji'
    | 'nameEn'
    | 'nameSv'
    | 'nameFi'
    | 'beltColor'
    | 'visuals'
    | 'descriptionEn'
    | 'descriptionSv'
    | 'descriptionFi'
    | 'publiclyVisible'
    | 'slug'
    | 'minAge'
    | 'nextRankId'
    | 'defaultProtocolForm'
    | 'twoStepAllowed'
  >
>;

@Injectable()
export class BeltRanksRepository {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {}

  async findById(id: string, tx?: DrizzleExecutor): Promise<DbBeltRank | null> {
    const conn = tx ?? this.db;
    const rows = await conn.select().from(beltRanks).where(eq(beltRanks.id, id)).limit(1);
    return rows[0] ?? null;
  }

  /** Alias for {@link findById} — satisfies the `LookupTableRepository` contract. */
  findByKey(key: string, tx?: DrizzleExecutor): Promise<DbBeltRank | null> {
    return this.findById(key, tx);
  }

  async findAll(tx?: DrizzleExecutor): Promise<DbBeltRank[]> {
    const conn = tx ?? this.db;
    return conn.select().from(beltRanks).orderBy(beltRanks.sortOrder, beltRanks.level);
  }

  /** Lookup by `(system_id, level)` within a scope (org-private or global). */
  async findBySystemAndLevel(
    organisationId: string | null,
    systemId: string,
    level: number,
    tx?: DrizzleExecutor,
  ): Promise<DbBeltRank | null> {
    const conn = tx ?? this.db;
    const orgFilter =
      organisationId === null
        ? isNull(beltRanks.organisationId)
        : eq(beltRanks.organisationId, organisationId);
    const rows = await conn
      .select()
      .from(beltRanks)
      .where(and(orgFilter, eq(beltRanks.systemId, systemId), eq(beltRanks.level, level)))
      .limit(1);
    return rows[0] ?? null;
  }

  async insert(input: DbNewBeltRank, tx?: DrizzleExecutor): Promise<DbBeltRank> {
    const conn = tx ?? this.db;
    const rows = await conn.insert(beltRanks).values(input).returning();
    if (!rows[0]) throw new Error('Insert returned no rows.');
    return rows[0];
  }

  async update(
    id: string,
    patch: BeltRankPatch,
    tx?: DrizzleExecutor,
  ): Promise<DbBeltRank | null> {
    const conn = tx ?? this.db;
    const rows = await conn
      .update(beltRanks)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(beltRanks.id, id))
      .returning();
    return rows[0] ?? null;
  }

  async delete(id: string, tx?: DrizzleExecutor): Promise<void> {
    const conn = tx ?? this.db;
    await conn.delete(beltRanks).where(eq(beltRanks.id, id));
  }

  // ---- Rank-delete guard helpers (spec §5 rule 6) ----

  /** Count `rank_history` rows referencing this rank — used by the delete guard. */
  async countHistoryUsingRank(rankId: string, tx?: DrizzleExecutor): Promise<number> {
    const conn = tx ?? this.db;
    const rows = await conn
      .select({ value: count() })
      .from(rankHistory)
      .where(eq(rankHistory.rankId, rankId));
    return Number(rows[0]?.value ?? 0);
  }

  /** Count `belt_ranks` rows pointing at this rank as their `next_rank_id`. */
  async countNextRankPointers(rankId: string, tx?: DrizzleExecutor): Promise<number> {
    const conn = tx ?? this.db;
    const rows = await conn
      .select({ value: count() })
      .from(beltRanks)
      .where(eq(beltRanks.nextRankId, rankId));
    return Number(rows[0]?.value ?? 0);
  }

  /** Count `shogo_titles` rows referencing this rank as their `min_rank_id`. */
  async countShogosUsingRank(rankId: string, tx?: DrizzleExecutor): Promise<number> {
    const conn = tx ?? this.db;
    const rows = await conn
      .select({ value: count() })
      .from(shogoTitles)
      .where(eq(shogoTitles.minRankId, rankId));
    return Number(rows[0]?.value ?? 0);
  }

  /**
   * v1 no-op: always returns 0.
   *
   * The full guard would query `user_profile.current_rank_id`, but that column
   * does not exist until followup D4 lands. Until then this method is a
   * placeholder so `BeltRanksService.delete` can call it unconditionally
   * without a code change when D4 ships.
   */
  async countUserProfilesUsingRank(_rankId: string, _tx?: DrizzleExecutor): Promise<number> {
    return 0;
  }

  async findPublicBySlug(slug: string) {
    const rows = await this.db
      .select({
        // rank columns — flat, matching DbBeltRank field names
        id: beltRanks.id,
        organisationId: beltRanks.organisationId,
        systemId: beltRanks.systemId,
        level: beltRanks.level,
        sortOrder: beltRanks.sortOrder,
        nameJa: beltRanks.nameJa,
        nameRomaji: beltRanks.nameRomaji,
        nameEn: beltRanks.nameEn,
        nameSv: beltRanks.nameSv,
        nameFi: beltRanks.nameFi,
        beltColor: beltRanks.beltColor,
        visuals: beltRanks.visuals,
        imageUpdatedAt: beltRanks.imageUpdatedAt,
        descriptionEn: beltRanks.descriptionEn,
        descriptionSv: beltRanks.descriptionSv,
        descriptionFi: beltRanks.descriptionFi,
        publiclyVisible: beltRanks.publiclyVisible,
        slug: beltRanks.slug,
        minAge: beltRanks.minAge,
        nextRankId: beltRanks.nextRankId,
        defaultProtocolForm: beltRanks.defaultProtocolForm,
        twoStepAllowed: beltRanks.twoStepAllowed,
        createdAt: beltRanks.createdAt,
        updatedAt: beltRanks.updatedAt,
        // joined belt_system columns
        systemCode: beltSystems.code,
        systemNameEn: beltSystems.nameEn,
        systemNameSv: beltSystems.nameSv,
        systemNameFi: beltSystems.nameFi,
        // joined organisations columns (left-joined — nullable when the rank is global)
        orgShortCode: organisations.shortCode,
        orgNameEn: organisations.nameEn,
        orgNameSv: organisations.nameSv,
        orgNameFi: organisations.nameFi,
      })
      .from(beltRanks)
      .innerJoin(beltSystems, eq(beltSystems.id, beltRanks.systemId))
      .leftJoin(organisations, eq(organisations.id, beltRanks.organisationId))
      .where(and(eq(beltRanks.slug, slug), eq(beltRanks.publiclyVisible, true)))
      .limit(1);
    return rows[0] ?? null;
  }

  /** The rank's picture, or null when it has none. */
  async findImage(rankId: string): Promise<DbBeltRankImage | null> {
    const rows = await this.db
      .select()
      .from(beltRankImages)
      .where(eq(beltRankImages.rankId, rankId))
      .limit(1);
    return rows[0] ?? null;
  }

  /** The picture of a publicly visible rank, by its slug; null otherwise. */
  async findPublicImage(slug: string): Promise<DbBeltRankImage | null> {
    const rows = await this.db
      .select({
        rankId: beltRankImages.rankId,
        contentType: beltRankImages.contentType,
        data: beltRankImages.data,
        updatedAt: beltRankImages.updatedAt,
      })
      .from(beltRankImages)
      .innerJoin(beltRanks, eq(beltRanks.id, beltRankImages.rankId))
      .where(and(eq(beltRanks.slug, slug), eq(beltRanks.publiclyVisible, true)))
      .limit(1);
    return rows[0] ?? null;
  }

  /** Sets (or replaces) the rank's picture and records when; returns the rank. */
  async setImage(rankId: string, contentType: string, data: Buffer): Promise<DbBeltRank | null> {
    return this.db.transaction(async (tx) => {
      const now = new Date();
      await tx
        .insert(beltRankImages)
        .values({ rankId, contentType, data, updatedAt: now })
        .onConflictDoUpdate({
          target: beltRankImages.rankId,
          set: { contentType, data, updatedAt: now },
        });
      const rows = await tx
        .update(beltRanks)
        .set({ imageUpdatedAt: now, updatedAt: now })
        .where(eq(beltRanks.id, rankId))
        .returning();
      return rows[0] ?? null;
    });
  }

  /** Removes the rank's picture; returns the rank. */
  async deleteImage(rankId: string): Promise<DbBeltRank | null> {
    return this.db.transaction(async (tx) => {
      await tx.delete(beltRankImages).where(eq(beltRankImages.rankId, rankId));
      const rows = await tx
        .update(beltRanks)
        .set({ imageUpdatedAt: null, updatedAt: new Date() })
        .where(eq(beltRanks.id, rankId))
        .returning();
      return rows[0] ?? null;
    });
  }
}
