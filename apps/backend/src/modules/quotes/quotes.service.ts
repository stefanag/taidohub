import { subject } from '@casl/ability';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ErrorCodes } from '@repo/contracts/errors';
import {
  QUOTE_FILE_FORMAT,
  type ImportQuotesResult,
  type Quote,
  type QuoteClub,
  type QuoteFile,
  type QuoteScopeQuery,
  type QuoteSettings,
  type SaveQuoteInput,
} from '@repo/contracts/quotes';

import { AbilityFactory } from '../../infrastructure/ability/ability.factory.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { FilesService, type Upload } from '../files/files.service.js';
import { MembershipsService } from '../memberships/memberships.service.js';
import { OrganisationsService } from '../organisations/organisations.service.js';

import { QuotesRepository, type QuoteFields } from './quotes.repository.js';

import type { DbQuote } from '../../infrastructure/database/schema/index.js';

/**
 * Quotes for the dashboard: a club's (managed by its orgadmins and
 * instructors) and the system standard quotes (managed by sysadmin), each in
 * Swedish, English and Finnish. See
 * docs/superpowers/plans/2026-12-16-dashboard-and-quotes.md and
 * docs/superpowers/plans/2026-12-16-multilingual-quotes.md.
 *
 * Every change checks `manage Quote` on the quote's own organisation (null
 * for a system quote) with the caller's ability; the controller gate cannot,
 * as the organisation comes from the query or the row.
 */
@Injectable()
export class QuotesService {
  constructor(
    private readonly repo: QuotesRepository,
    private readonly files: FilesService,
    private readonly memberships: MembershipsService,
    private readonly orgs: OrganisationsService,
    private readonly abilityFactory: AbilityFactory,
  ) {}

  /** The clubs the caller may manage quotes for, by name. */
  async clubs(actor: AuthenticatedUser): Promise<QuoteClub[]> {
    const ability = this.abilityFactory.createForUser(actor);
    const candidates =
      actor.role === 'sysadmin'
        ? await this.orgs.listClubs()
        : (
            await Promise.all(
              [...new Set(actor.memberships.map((m) => m.organisationId))].map((id) =>
                this.orgs.findById(id),
              ),
            )
          ).filter((o) => o !== null && o.type === 'club');
    return candidates
      .filter(
        (o) => o !== null && ability.can('manage', subject('Quote', { organisationId: o.id })),
      )
      .map((o) => ({ id: o!.id, nameEn: o!.nameEn, nameSv: o!.nameSv, nameFi: o!.nameFi }))
      .sort((a, b) => a.nameSv.localeCompare(b.nameSv, 'sv'));
  }

  async list(actor: AuthenticatedUser, scope: QuoteScopeQuery): Promise<Quote[]> {
    const organisationId = await this.manageableScope(actor, scope);
    return this.toApiList(await this.repo.listByScope(organisationId));
  }

  async create(
    actor: AuthenticatedUser,
    scope: QuoteScopeQuery,
    input: SaveQuoteInput,
  ): Promise<Quote> {
    const organisationId = await this.manageableScope(actor, scope);
    const row = await this.repo.insert(organisationId, fields(input), actor.id);
    return (await this.toApiList([row]))[0]!;
  }

  /**
   * The scope's quotes as a file: texts, original text, sources and fallback
   * background, without pictures or ids.
   */
  async exportFile(actor: AuthenticatedUser, scope: QuoteScopeQuery): Promise<QuoteFile> {
    const organisationId = await this.manageableScope(actor, scope);
    const rows = await this.repo.listByScope(organisationId);
    return {
      format: QUOTE_FILE_FORMAT,
      version: 1,
      exportedAt: new Date().toISOString(),
      quotes: rows.map((r) => ({
        text: { sv: r.textSv, en: r.textEn, fi: r.textFi },
        originalText: r.originalText,
        source: { sv: r.sourceSv, en: r.sourceEn, fi: r.sourceFi },
        fallbackBackground: r.fallbackBackground,
      })),
    };
  }

  /**
   * Adds a batch of a file's quotes to the scope, all or none. A quote whose
   * three texts equal an existing quote's in the scope, or an earlier one's in
   * the batch, is skipped, so importing the same file twice adds nothing.
   */
  async importQuotes(
    actor: AuthenticatedUser,
    scope: QuoteScopeQuery,
    quotesToImport: SaveQuoteInput[],
  ): Promise<ImportQuotesResult> {
    const organisationId = await this.manageableScope(actor, scope);
    const seen = new Set(
      (await this.repo.listByScope(organisationId)).map((r) =>
        textKey(r.textSv, r.textEn, r.textFi),
      ),
    );
    const fresh: QuoteFields[] = [];
    for (const input of quotesToImport) {
      const key = textKey(input.text.sv, input.text.en, input.text.fi);
      if (seen.has(key)) continue;
      seen.add(key);
      fresh.push(fields(input));
    }
    const imported = await this.repo.insertMany(organisationId, fresh, actor.id);
    return { imported, skipped: quotesToImport.length - imported };
  }

  async update(actor: AuthenticatedUser, id: string, input: SaveQuoteInput): Promise<Quote> {
    await this.findManageable(actor, id);
    const row = await this.repo.update(id, fields(input));
    if (!row) throw notFound(id);
    return (await this.toApiList([row]))[0]!;
  }

  /** Deletes the quote, then its background picture. */
  async delete(actor: AuthenticatedUser, id: string): Promise<void> {
    await this.findManageable(actor, id);
    const row = await this.repo.delete(id);
    await this.files.remove(row?.backgroundFileId ?? null);
  }

  /** Stores an uploaded picture (purpose `quote-background`) and removes the one it replaces. */
  async setBackground(actor: AuthenticatedUser, id: string, upload: Upload): Promise<Quote> {
    const existing = await this.findManageable(actor, id);
    const { linked } = await this.files.store(
      'quote-background',
      upload,
      actor.id,
      async (file) => {
        const row = await this.repo.setBackground(id, file.id);
        if (!row) throw notFound(id);
        return row;
      },
    );
    await this.files.remove(existing.backgroundFileId);
    return (await this.toApiList([linked]))[0]!;
  }

  async removeBackground(actor: AuthenticatedUser, id: string): Promise<Quote> {
    const existing = await this.findManageable(actor, id);
    const row = (await this.repo.setBackground(id, null)) ?? existing;
    await this.files.remove(existing.backgroundFileId);
    return (await this.toApiList([row]))[0]!;
  }

  /**
   * A random quote for the caller's dashboard, every candidate with the same
   * chance. For a member of a club (decision 8 of the dashboard plan: the most
   * recently changed student membership, else the first club where they
   * teach or administer): the club's own quotes together with the system
   * quotes, or only the club's own when the club has turned the system quotes
   * off and has any. For anyone else (a federation member, a user without an
   * organisation): a system quote. null when there is none.
   */
  async random(actor: AuthenticatedUser): Promise<Quote | null> {
    const club = await this.clubOf(actor);
    let row: DbQuote | null;
    if (club === null) {
      row = await this.repo.findRandom(null, true);
    } else if ((await this.repo.findSettings(club))?.includeSystemQuotes ?? true) {
      row = await this.repo.findRandom(club, true);
    } else {
      row = (await this.repo.findRandom(club, false)) ?? (await this.repo.findRandom(null, true));
    }
    return row ? (await this.toApiList([row]))[0]! : null;
  }

  /** A club's quote settings, the defaults when it has none saved. */
  async settings(actor: AuthenticatedUser, organisationId: string): Promise<QuoteSettings> {
    await this.manageableScope(actor, { organisationId });
    const row = await this.repo.findSettings(organisationId);
    return { organisationId, includeSystemQuotes: row?.includeSystemQuotes ?? true };
  }

  async saveSettings(
    actor: AuthenticatedUser,
    organisationId: string,
    includeSystemQuotes: boolean,
  ): Promise<QuoteSettings> {
    await this.manageableScope(actor, { organisationId });
    const row = await this.repo.saveSettings(organisationId, includeSystemQuotes);
    return { organisationId, includeSystemQuotes: row.includeSystemQuotes };
  }

  private async clubOf(actor: AuthenticatedUser): Promise<string | null> {
    const memberships = await this.memberships.listForUser(actor.id);
    const ordered = [
      ...memberships
        .filter((m) => m.role === 'student')
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()),
      ...memberships.filter((m) => m.role !== 'student'),
    ];
    for (const m of ordered) {
      const org = await this.orgs.findById(m.organisationId);
      if (org?.type === 'club') return org.id;
    }
    return null;
  }

  /**
   * The organisation a list or create is for, after checking that the
   * caller may manage its quotes: a club, or null for the system quotes.
   */
  private async manageableScope(
    actor: AuthenticatedUser,
    scope: QuoteScopeQuery,
  ): Promise<string | null> {
    const organisationId = scope.scope === 'system' ? null : scope.organisationId!;
    this.assertCanManage(actor, organisationId);
    if (organisationId !== null) {
      const org = await this.orgs.findById(organisationId);
      if (!org) {
        throw new NotFoundException({
          error: {
            code: ErrorCodes.NOT_FOUND,
            message: `Organisation ${organisationId} not found.`,
          },
        });
      }
      if (org.type !== 'club') {
        throw new BadRequestException({
          error: {
            code: ErrorCodes.VALIDATION_FAILED,
            message: 'Quotes belong to a club or to the system.',
          },
        });
      }
    }
    return organisationId;
  }

  private async findManageable(actor: AuthenticatedUser, id: string): Promise<DbQuote> {
    const row = await this.repo.findById(id);
    if (!row) throw notFound(id);
    this.assertCanManage(actor, row.organisationId);
    return row;
  }

  private assertCanManage(actor: AuthenticatedUser, organisationId: string | null): void {
    const ability = this.abilityFactory.createForUser(actor);
    if (ability.cannot('manage', subject('Quote', { organisationId }))) {
      throw new ForbiddenException({
        error: {
          code: ErrorCodes.FORBIDDEN,
          message:
            organisationId === null
              ? 'Only sysadmin manages the system standard quotes.'
              : "You may not manage this club's quotes.",
        },
      });
    }
  }

  private async toApiList(rows: DbQuote[]): Promise<Quote[]> {
    const urls = await this.files.urls(rows.map((r) => r.backgroundFileId));
    return rows.map((r) => ({
      id: r.id,
      organisationId: r.organisationId,
      text: { sv: r.textSv, en: r.textEn, fi: r.textFi },
      originalText: r.originalText,
      source: { sv: r.sourceSv, en: r.sourceEn, fi: r.sourceFi },
      imageUrl: r.backgroundFileId ? (urls.get(r.backgroundFileId) ?? null) : null,
      fallbackBackground: r.fallbackBackground,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }
}

/** What makes two quotes the same for an import: the three texts, trimmed. */
function textKey(sv: string, en: string, fi: string): string {
  return JSON.stringify([sv.trim(), en.trim(), fi.trim()]);
}

function fields(input: SaveQuoteInput): QuoteFields {
  return {
    textSv: input.text.sv,
    textEn: input.text.en,
    textFi: input.text.fi,
    originalText: input.originalText || null,
    sourceSv: input.source?.sv || null,
    sourceEn: input.source?.en || null,
    sourceFi: input.source?.fi || null,
    fallbackBackground: input.fallbackBackground,
  };
}

function notFound(id: string): NotFoundException {
  return new NotFoundException({
    error: { code: ErrorCodes.NOT_FOUND, message: `Quote ${id} not found.` },
  });
}
