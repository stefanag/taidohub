import { z } from 'zod';

/**
 * Quotes shown on the dashboard. A quote belongs to a club (managed by the
 * club's orgadmins and instructors) or is a system standard quote
 * (`organisationId` null, managed by sysadmin, shown to users without a
 * club and to club members whose club has no quote in their language).
 * Each quote is in one language. See
 * docs/superpowers/plans/2026-12-16-dashboard-and-quotes.md.
 */

const UUID_EXAMPLE = 'c5a1d6f0-9f3a-4b2c-8d4e-6f7a8b9c0d1e';

export const QUOTE_LANGS = ['sv', 'en', 'fi'] as const;
export const QuoteLangSchema = z
  .enum(QUOTE_LANGS)
  .meta({ id: 'QuoteLang', description: 'The language a quote is written in.' });
export type QuoteLang = z.infer<typeof QuoteLangSchema>;

export const QUOTE_FALLBACK_BACKGROUNDS = ['gradient', 'standard'] as const;
export const QuoteFallbackBackgroundSchema = z.enum(QUOTE_FALLBACK_BACKGROUNDS).meta({
  id: 'QuoteFallbackBackground',
  description:
    'What the card shows behind a quote without its own picture: a gradient, or the standard picture (an enso).',
});
export type QuoteFallbackBackground = z.infer<typeof QuoteFallbackBackgroundSchema>;

export const QUOTE_TEXT_MAX = 300;
export const QUOTE_ORIGINAL_MAX = 120;
export const QUOTE_SOURCE_MAX = 120;

export const QuoteSchema = z
  .object({
    id: z.uuid(),
    /** The club it belongs to; null for a system standard quote. */
    organisationId: z.uuid().nullable(),
    lang: QuoteLangSchema,
    text: z.string(),
    /** The quote in its original language (e.g. Japanese); null when not given. */
    originalText: z.string().nullable(),
    /** Who said it, or where it comes from; null when not given. */
    source: z.string().nullable(),
    /**
     * The quote's own background picture, a private file read with the
     * session (`/api/files/<id>`); null when it has none.
     */
    imageUrl: z.string().nullable(),
    fallbackBackground: QuoteFallbackBackgroundSchema,
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({
    id: 'Quote',
    description:
      'A quote for the dashboard. organisationId=null means a system standard quote. Without imageUrl, fallbackBackground decides the background.',
    example: {
      id: '7d3a2e0e-2e8c-4b7a-9a6e-1f9d1e54b8f5',
      organisationId: UUID_EXAMPLE,
      lang: 'sv',
      text: 'Fall sju gånger, res dig åtta.',
      originalText: '七転び八起き',
      source: 'Japanskt ordspråk',
      imageUrl: null,
      fallbackBackground: 'standard',
      createdAt: '2026-12-16T10:00:00.000Z',
      updatedAt: '2026-12-16T10:00:00.000Z',
    },
  });
export type Quote = z.infer<typeof QuoteSchema>;

/** Optional text; the backend stores an empty string as null. */
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const SaveQuoteSchema = z
  .object({
    lang: QuoteLangSchema,
    text: z.string().trim().min(1).max(QUOTE_TEXT_MAX),
    originalText: optionalText(QUOTE_ORIGINAL_MAX),
    source: optionalText(QUOTE_SOURCE_MAX),
    fallbackBackground: QuoteFallbackBackgroundSchema,
  })
  .meta({
    id: 'SaveQuoteInput',
    description:
      'A quote to create or replace. Its background picture is set separately (PUT /api/quotes/:id/background).',
    example: {
      lang: 'sv',
      text: 'Fall sju gånger, res dig åtta.',
      originalText: '七転び八起き',
      source: 'Japanskt ordspråk',
      fallbackBackground: 'standard',
    },
  });
export type SaveQuoteInput = z.infer<typeof SaveQuoteSchema>;

/**
 * Whose quotes: a club's (`organisationId`) or the system standard quotes
 * (`scope=system`). Exactly one of the two.
 */
export const QuoteScopeQuerySchema = z
  .object({
    organisationId: z.uuid().optional(),
    scope: z.literal('system').optional(),
  })
  .refine((q) => (q.organisationId ? !q.scope : q.scope === 'system'), {
    message: 'Give either organisationId or scope=system.',
  })
  .meta({
    id: 'QuoteScopeQuery',
    description: "A club's quotes (organisationId) or the system standard quotes (scope=system).",
    example: { organisationId: UUID_EXAMPLE },
  });
export type QuoteScopeQuery = z.infer<typeof QuoteScopeQuerySchema>;

export const RandomQuoteQuerySchema = z
  .object({ lang: QuoteLangSchema })
  .meta({ id: 'RandomQuoteQuery', example: { lang: 'sv' } });
export type RandomQuoteQuery = z.infer<typeof RandomQuoteQuerySchema>;

/** A random quote for the dashboard, or null when there is none in the language. */
export const RandomQuoteSchema = z.object({ quote: QuoteSchema.nullable() }).meta({
  id: 'RandomQuote',
  description:
    "A random quote in the language: from the user's club, else a system standard quote. null when there is none.",
});
export type RandomQuote = z.infer<typeof RandomQuoteSchema>;

/** A club the caller may manage quotes for. */
export const QuoteClubSchema = z
  .object({ id: z.uuid(), nameEn: z.string(), nameSv: z.string(), nameFi: z.string() })
  .meta({
    id: 'QuoteClub',
    example: {
      id: UUID_EXAMPLE,
      nameEn: 'Taido Club',
      nameSv: 'Taidoklubben',
      nameFi: 'Taidoseura',
    },
  });
export type QuoteClub = z.infer<typeof QuoteClubSchema>;
