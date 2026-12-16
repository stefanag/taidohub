import { subject } from '@casl/ability';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ErrorCodes } from '@repo/contracts/errors';
import {
  type Quote,
  type QuoteClub,
  type QuoteLang,
  type QuoteScopeQuery,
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
 * instructors) and the system standard quotes (managed by sysadmin). See
 * docs/superpowers/plans/2026-12-16-dashboard-and-quotes.md.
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
   * A random quote in the language for the caller's dashboard: from the
   * caller's club (decision 8: the most recently changed student membership,
   * else the first club where they teach or administer), else a system
   * standard quote (decisions 2 and 7). null when there is none.
   */
  async random(actor: AuthenticatedUser, lang: QuoteLang): Promise<Quote | null> {
    const club = await this.clubOf(actor);
    const row =
      (club ? await this.repo.findRandom(club, lang) : null) ??
      (await this.repo.findRandom(null, lang));
    return row ? (await this.toApiList([row]))[0]! : null;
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
      lang: r.lang,
      text: r.text,
      originalText: r.originalText,
      source: r.source,
      imageUrl: r.backgroundFileId ? (urls.get(r.backgroundFileId) ?? null) : null,
      fallbackBackground: r.fallbackBackground,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }
}

function fields(input: SaveQuoteInput): QuoteFields {
  return {
    lang: input.lang,
    text: input.text,
    originalText: input.originalText || null,
    source: input.source || null,
    fallbackBackground: input.fallbackBackground,
  };
}

function notFound(id: string): NotFoundException {
  return new NotFoundException({
    error: { code: ErrorCodes.NOT_FOUND, message: `Quote ${id} not found.` },
  });
}
