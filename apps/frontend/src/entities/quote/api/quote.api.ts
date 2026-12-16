import {
  QuoteClubSchema,
  QuoteSchema,
  QuoteSettingsSchema,
  RandomQuoteSchema,
  type Quote,
  type QuoteClub,
  type QuoteScopeQuery,
  type QuoteSettings,
  type SaveQuoteInput,
} from '@repo/contracts/quotes';
import { QuotesRoutes } from '@repo/contracts/routes';

import { apiUrl, httpClient, uploadFile } from '@/shared/api';

/** Network surface for the Quote entity. */

/** A quote with its picture address made absolute, ready for an `<img src>`. */
function withPictureUrl(quote: Quote): Quote {
  return quote.imageUrl ? { ...quote, imageUrl: apiUrl(quote.imageUrl) } : quote;
}

function scopeQuery(scope: QuoteScopeQuery): Record<string, string | undefined> {
  return scope.scope === 'system' ? { scope: 'system' } : { organisationId: scope.organisationId };
}

export async function getQuotes(scope: QuoteScopeQuery): Promise<Quote[]> {
  const raw = await httpClient(QuotesRoutes.list, { query: scopeQuery(scope) });
  return QuoteSchema.array().parse(raw).map(withPictureUrl);
}

export async function createQuote(scope: QuoteScopeQuery, input: SaveQuoteInput): Promise<Quote> {
  const raw = await httpClient(QuotesRoutes.list, {
    method: 'POST',
    query: scopeQuery(scope),
    body: input,
  });
  return withPictureUrl(QuoteSchema.parse(raw));
}

export async function updateQuote(id: string, input: SaveQuoteInput): Promise<Quote> {
  const raw = await httpClient(QuotesRoutes.byId(id), { method: 'PUT', body: input });
  return withPictureUrl(QuoteSchema.parse(raw));
}

export async function deleteQuote(id: string): Promise<void> {
  await httpClient(QuotesRoutes.byId(id), { method: 'DELETE' });
}

/** Sets or replaces a quote's background picture: the file itself, as its own type. */
export async function setQuoteBackground(id: string, file: File): Promise<Quote> {
  const raw = await uploadFile(QuotesRoutes.background(id), file);
  return withPictureUrl(QuoteSchema.parse(raw));
}

export async function removeQuoteBackground(id: string): Promise<Quote> {
  const raw = await httpClient(QuotesRoutes.background(id), { method: 'DELETE' });
  return withPictureUrl(QuoteSchema.parse(raw));
}

/** A random quote for the dashboard, in all three languages; null when there is none. */
export async function getRandomQuote(): Promise<Quote | null> {
  const raw = await httpClient(QuotesRoutes.random);
  const { quote } = RandomQuoteSchema.parse(raw);
  return quote ? withPictureUrl(quote) : null;
}

/** The clubs the caller may manage quotes for. */
export async function getQuoteClubs(): Promise<QuoteClub[]> {
  const raw = await httpClient(QuotesRoutes.clubs);
  return QuoteClubSchema.array().parse(raw);
}

/** A club's quote settings. */
export async function getQuoteSettings(organisationId: string): Promise<QuoteSettings> {
  const raw = await httpClient(QuotesRoutes.settings, { query: { organisationId } });
  return QuoteSettingsSchema.parse(raw);
}

/** Turns the system standard quotes on or off for a club's members. */
export async function saveQuoteSettings(
  organisationId: string,
  includeSystemQuotes: boolean,
): Promise<QuoteSettings> {
  const raw = await httpClient(QuotesRoutes.settings, {
    method: 'PUT',
    query: { organisationId },
    body: { includeSystemQuotes },
  });
  return QuoteSettingsSchema.parse(raw);
}
