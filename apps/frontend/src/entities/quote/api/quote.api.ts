import {
  ImportQuotesResultSchema,
  QUOTE_IMPORT_BATCH,
  QuoteClubSchema,
  QuoteFileSchema,
  QuoteSchema,
  QuoteSettingsSchema,
  RandomQuoteSchema,
  type ImportQuotesResult,
  type Quote,
  type QuoteClub,
  type QuoteFile,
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

/** The scope's quotes as a file: texts and fallback backgrounds, no pictures. */
export async function exportQuotes(scope: QuoteScopeQuery): Promise<QuoteFile> {
  const raw = await httpClient(QuotesRoutes.export, { query: scopeQuery(scope) });
  return QuoteFileSchema.parse(raw);
}

/**
 * Adds a file's quotes to the scope, in batches the API accepts. Quotes the
 * scope already has (the same three texts) are skipped, so importing a file
 * again after a batch failed adds only what is still missing.
 */
export async function importQuotes(
  scope: QuoteScopeQuery,
  file: QuoteFile,
): Promise<ImportQuotesResult> {
  const total = { imported: 0, skipped: 0 };
  for (let i = 0; i < file.quotes.length; i += QUOTE_IMPORT_BATCH) {
    const raw = await httpClient(QuotesRoutes.import, {
      method: 'POST',
      query: scopeQuery(scope),
      body: { quotes: file.quotes.slice(i, i + QUOTE_IMPORT_BATCH) },
    });
    const batch = ImportQuotesResultSchema.parse(raw);
    total.imported += batch.imported;
    total.skipped += batch.skipped;
  }
  return total;
}

/**
 * Reads a chosen file as a quote file. Throws `QuoteFileError` when it is not
 * JSON (`notJson`) or not a quote file with every quote complete (`invalid`).
 */
export async function readQuoteFile(file: File): Promise<QuoteFile> {
  let json: unknown;
  try {
    json = JSON.parse(await file.text());
  } catch {
    throw new QuoteFileError('notJson');
  }
  const parsed = QuoteFileSchema.safeParse(json);
  if (!parsed.success) throw new QuoteFileError('invalid');
  return parsed.data;
}

export class QuoteFileError extends Error {
  constructor(readonly reason: 'notJson' | 'invalid') {
    super(`Not a quote file (${reason}).`);
    this.name = 'QuoteFileError';
  }
}

/** Saves a quote file to the user's device. */
export function downloadQuoteFile(file: QuoteFile, scope: QuoteScopeQuery): void {
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `taidohub-quotes-${scope.scope === 'system' ? 'system' : 'club'}-${file.exportedAt.slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
