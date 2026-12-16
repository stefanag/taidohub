import { Inject, Injectable } from '@nestjs/common';
import { asc, eq, isNull, or, sql, type SQL } from 'drizzle-orm';

import { DRIZZLE, type DrizzleDb } from '../../infrastructure/database/client.js';
import {
  quoteSettings,
  quotes,
  type DbQuote,
  type DbQuoteSettings,
  type NewDbQuote,
} from '../../infrastructure/database/schema/index.js';

/** The fields a save writes; the rest are the row's own. */
export type QuoteFields = Pick<
  NewDbQuote,
  | 'textSv'
  | 'textEn'
  | 'textFi'
  | 'originalText'
  | 'sourceSv'
  | 'sourceEn'
  | 'sourceFi'
  | 'fallbackBackground'
>;

/** A club's quotes, or the system standard quotes (`organisationId` null). */
function scopeOf(organisationId: string | null): SQL {
  return organisationId === null
    ? isNull(quotes.organisationId)
    : eq(quotes.organisationId, organisationId);
}

/** The only place `quotes` and `quote_settings` are read or written. */
@Injectable()
export class QuotesRepository {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {}

  async listByScope(organisationId: string | null): Promise<DbQuote[]> {
    return this.db
      .select()
      .from(quotes)
      .where(scopeOf(organisationId))
      .orderBy(asc(quotes.createdAt));
  }

  /**
   * One quote picked at random, every quote with the same chance: from the
   * club's own quotes, together with the system quotes when `withSystem`
   * (`organisationId` null: the system quotes alone). null when there is none.
   */
  async findRandom(organisationId: string | null, withSystem: boolean): Promise<DbQuote | null> {
    const where =
      organisationId !== null && withSystem
        ? or(eq(quotes.organisationId, organisationId), isNull(quotes.organisationId))
        : scopeOf(organisationId);
    const rows = await this.db
      .select()
      .from(quotes)
      .where(where)
      .orderBy(sql`random()`)
      .limit(1);
    return rows[0] ?? null;
  }

  async findById(id: string): Promise<DbQuote | null> {
    const rows = await this.db.select().from(quotes).where(eq(quotes.id, id)).limit(1);
    return rows[0] ?? null;
  }

  async insert(
    organisationId: string | null,
    fields: QuoteFields,
    createdByUserId: string,
  ): Promise<DbQuote> {
    const [row] = await this.db
      .insert(quotes)
      .values({ ...fields, organisationId, createdByUserId })
      .returning();
    return row!;
  }

  /** Adds several quotes to the scope in one statement: all of them or none. */
  async insertMany(
    organisationId: string | null,
    items: QuoteFields[],
    createdByUserId: string,
  ): Promise<number> {
    if (items.length === 0) return 0;
    const rows = await this.db
      .insert(quotes)
      .values(items.map((fields) => ({ ...fields, organisationId, createdByUserId })))
      .returning({ id: quotes.id });
    return rows.length;
  }

  async update(id: string, fields: QuoteFields): Promise<DbQuote | null> {
    const rows = await this.db
      .update(quotes)
      .set({ ...fields, updatedAt: new Date() })
      .where(eq(quotes.id, id))
      .returning();
    return rows[0] ?? null;
  }

  async setBackground(id: string, backgroundFileId: string | null): Promise<DbQuote | null> {
    const rows = await this.db
      .update(quotes)
      .set({ backgroundFileId, updatedAt: new Date() })
      .where(eq(quotes.id, id))
      .returning();
    return rows[0] ?? null;
  }

  async delete(id: string): Promise<DbQuote | null> {
    const rows = await this.db.delete(quotes).where(eq(quotes.id, id)).returning();
    return rows[0] ?? null;
  }

  /** A club's quote settings; null when it has none saved (the defaults apply). */
  async findSettings(organisationId: string): Promise<DbQuoteSettings | null> {
    const rows = await this.db
      .select()
      .from(quoteSettings)
      .where(eq(quoteSettings.organisationId, organisationId))
      .limit(1);
    return rows[0] ?? null;
  }

  async saveSettings(
    organisationId: string,
    includeSystemQuotes: boolean,
  ): Promise<DbQuoteSettings> {
    const [row] = await this.db
      .insert(quoteSettings)
      .values({ organisationId, includeSystemQuotes })
      .onConflictDoUpdate({
        target: quoteSettings.organisationId,
        set: { includeSystemQuotes, updatedAt: new Date() },
      })
      .returning();
    return row!;
  }
}
