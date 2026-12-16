import { ConflictException, Injectable } from '@nestjs/common';


import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import {
  type DbShogoTitle,
  type DbNewShogoTitle,
} from '../../infrastructure/database/schema/index.js';
import { FilesService, type Upload } from '../files/files.service.js';

import { LookupTableService } from './lookup-table.service.js';
import { ShogoTitlePatch, ShogoTitlesRepository } from './shogo-titles.repository.js';

import type {
  CreateShogoTitleInput,
  ShogoTitle,
  UpdateShogoTitleInput,
} from '@repo/contracts/shogo-titles';

/**
 * CRUD for `shogo_titles` — Renshi, Kyoshi, Hanshi (sortable
 * honorifics). Extends {@link LookupTableService}. The natural key
 * is the textual `code` ('renshi', 'kyoshi', etc.) rather than a
 * UUID; controllers and specs still call `findByCode(code)`, so a
 * thin alias preserves that public surface without bypassing the
 * base.
 *
 * The delete guard is two-table: a shogo can be referenced from
 * `rank_history.shogo_title` AND `user_profile.shogo_title`. Both
 * counts are summed for the user-facing message.
 *
 * A title may have an uploaded belt picture (purpose `belt-image`), set and
 * removed like a rank's; without one the belt is drawn from `visuals`.
 */
@Injectable()
export class ShogoTitlesService extends LookupTableService<
  string,
  DbShogoTitle,
  ShogoTitle,
  CreateShogoTitleInput,
  UpdateShogoTitleInput,
  DbNewShogoTitle,
  ShogoTitlePatch
> {
  protected readonly entityLabel = 'Shogo title';

  constructor(
    protected readonly repo: ShogoTitlesRepository,
    private readonly files: FilesService,
  ) {
    super();
  }

  /**
   * Picture URLs by file id, filled before rows are mapped. A file never
   * changes (a new picture is a new file), so an entry stays true for good.
   */
  private readonly imageUrls = new Map<string, string>();

  protected override async beforeToApi(rows: DbShogoTitle[]): Promise<void> {
    const missing = rows
      .map((r) => r.imageFileId)
      .filter((id): id is string => id !== null && !this.imageUrls.has(id));
    if (missing.length === 0) return;
    for (const [id, url] of await this.files.urls(missing)) this.imageUrls.set(id, url);
  }

  /**
   * Stores an uploaded picture (purpose `belt-image`) as the title's belt
   * picture and removes the one it replaces. Sysadmin only, like every
   * title change (`manage ShogoTitle`, checked by the controller).
   */
  async setImage(code: string, upload: Upload, actor: AuthenticatedUser): Promise<ShogoTitle> {
    const existing = await this.repo.findByCode(code);
    if (!existing) throw this.notFound(code);
    const { linked } = await this.files.store('belt-image', upload, actor.id, async (file) => {
      const row = await this.repo.update(code, { imageFileId: file.id });
      if (!row) throw this.notFound(code);
      return row;
    });
    await this.files.remove(existing.imageFileId);
    await this.beforeToApi([linked]);
    return this.toApi(linked);
  }

  /** Removes the title's picture; its belt is drawn from its colours again. */
  async removeImage(code: string): Promise<ShogoTitle> {
    const existing = await this.repo.findByCode(code);
    if (!existing) throw this.notFound(code);
    if (!existing.imageFileId) return this.findByKey(code);
    const row = await this.repo.update(code, { imageFileId: null });
    await this.files.remove(existing.imageFileId);
    return this.toApi(row ?? { ...existing, imageFileId: null });
  }

  /** Deletes the title, then its picture. */
  override async delete(code: string): Promise<void> {
    const existing = await this.repo.findByCode(code);
    await super.delete(code);
    await this.files.remove(existing?.imageFileId ?? null);
  }

  findByCode(code: string): Promise<ShogoTitle> {
    return this.findByKey(code);
  }

  protected override async lookupByKey(key: string) {
    return this.repo.findByCode(key);
  }

  override create(
    input: CreateShogoTitleInput,
    _actor?: AuthenticatedUser,
  ): Promise<ShogoTitle> {
    return super.create(input);
  }

  override update(
    code: string,
    input: UpdateShogoTitleInput,
    _actor?: AuthenticatedUser,
  ): Promise<ShogoTitle> {
    return super.update(code, input);
  }

  protected toApi(row: DbShogoTitle): ShogoTitle {
    return {
      code: row.code,
      nameEn: row.nameEn,
      nameSv: row.nameSv,
      nameFi: row.nameFi,
      nameJa: row.nameJa,
      minRankId: row.minRankId,
      sortOrder: row.sortOrder,
      visuals: row.visuals as ShogoTitle['visuals'],
      imageUrl: row.imageFileId ? (this.imageUrls.get(row.imageFileId) ?? null) : null,
    };
  }

  protected inputToInsertValues(input: CreateShogoTitleInput): DbNewShogoTitle {
    return {
      code: input.code,
      nameEn: input.nameEn,
      nameSv: input.nameSv,
      nameFi: input.nameFi,
      nameJa: input.nameJa,
      minRankId: input.minRankId,
      sortOrder: input.sortOrder ?? 0,
      visuals: input.visuals,
    };
  }

  protected inputToPatch(input: UpdateShogoTitleInput): ShogoTitlePatch {
    const patch: ShogoTitlePatch = {};
    if ('nameEn' in input) patch.nameEn = input.nameEn!;
    if ('nameSv' in input) patch.nameSv = input.nameSv!;
    if ('nameFi' in input) patch.nameFi = input.nameFi!;
    if ('nameJa' in input) patch.nameJa = input.nameJa!;
    if ('minRankId' in input) patch.minRankId = input.minRankId!;
    if ('sortOrder' in input) patch.sortOrder = input.sortOrder!;
    if ('visuals' in input) patch.visuals = input.visuals!;
    return patch;
  }

  protected async assertCanDelete(existing: DbShogoTitle): Promise<void> {
    const [history, profiles] = await Promise.all([
      this.repo.countHistoryUsingShogo(existing.code),
      this.repo.countProfilesUsingShogo(existing.code),
    ]);
    if (history + profiles > 0) {
      throw new ConflictException({
        error: {
          code: 'SHOGO_IN_USE',
          message: `Cannot delete: ${history} history row(s), ${profiles} user profile(s) still reference this shogo.`,
          params: { history, profiles },
        },
      });
    }
  }
}
