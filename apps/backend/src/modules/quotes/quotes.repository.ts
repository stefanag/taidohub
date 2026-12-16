import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull, sql, type SQL } from 'drizzle-orm';

import { DRIZZLE, type DrizzleDb } from '../../infrastructure/database/client.js';
import {
  quotes,
  type DbQuote,
  type NewDbQuote,
} from '../../infrastructure/database/schema/index.js';

/** The fields a save writes; the rest are the row's own. */
export type QuoteFields = Pick<
  NewDbQuote,
  'lang' | 'text' | 'originalText' | 'source' | 'fallbackBackground'
>;

/** A club's quotes, or the system standard quotes (`organisationId` null). */
function scopeOf(organisationId: string | null): SQL {
  return organisationId === null
    ? isNull(quotes.organisationId)
    : eq(quotes.organisationId, organisationId);
}

/** The only place `quotes` is read or written. */
@Injectable()
export class QuotesRepository {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {}

  async listByScope(organisationId: string | null): Promise<DbQuote[]> {
    return this.db
      .select()
      .from(quotes)
      .where(scopeOf(organisationId))
      .orderBy(asc(quotes.lang), asc(quotes.createdAt));
  }

  /** One quote in the scope and language, picked at random; null when there is none. */
  async findRandom(organisationId: string | null, lang: string): Promise<DbQuote | null> {
    const rows = await this.db
      .select()
      .from(quotes)
      .where(and(scopeOf(organisationId), eq(quotes.lang, lang as DbQuote['lang'])))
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
}
