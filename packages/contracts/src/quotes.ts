import { z } from 'zod';

/**
 * Quotes shown on the dashboard. A quote belongs to a club (managed by the
 * club's orgadmins and instructors) or is a system standard quote
 * (`organisationId` null, managed by sysadmin). Every quote is written in
 * Swedish, English and Finnish, and has one background for all three.
 *
 * A club member gets a random quote from the club's own quotes together with
 * the system quotes, unless the club has turned the system quotes off;
 * everyone else gets a system quote. See
 * docs/superpowers/plans/2026-12-16-multilingual-quotes.md.
 */

const UUID_EXAMPLE = 'c5a1d6f0-9f3a-4b2c-8d4e-6f7a8b9c0d1e';

/** The languages every quote is written in, as the keys of its texts. */
export const QUOTE_LANGS = ['sv', 'en', 'fi'] as const;
export const QuoteLangSchema = z
  .enum(QUOTE_LANGS)
  .meta({ id: 'QuoteLang', description: 'A language a quote is written in.' });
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

/** The quote in each language. */
export const QuoteTextsSchema = z
  .object({ sv: z.string(), en: z.string(), fi: z.string() })
  .meta({ id: 'QuoteTexts', description: 'The quote in Swedish, English and Finnish.' });
export type QuoteTexts = z.infer<typeof QuoteTextsSchema>;

/** Who said it, or where it comes from, in each language; null where not given. */
export const QuoteSourcesSchema = z
  .object({ sv: z.string().nullable(), en: z.string().nullable(), fi: z.string().nullable() })
  .meta({
    id: 'QuoteSources',
    description:
      "The quote's source per language; null where not given. The card falls back to English, then to any other.",
  });
export type QuoteSources = z.infer<typeof QuoteSourcesSchema>;

export const QuoteSchema = z
  .object({
    id: z.uuid(),
    /** The club it belongs to; null for a system standard quote. */
    organisationId: z.uuid().nullable(),
    text: QuoteTextsSchema,
    /** The quote in its original language (e.g. Japanese); null when not given. */
    originalText: z.string().nullable(),
    source: QuoteSourcesSchema,
    /**
     * The quote's own background picture, a private file read with the
     * session (`/api/files/<id>`); null when it has none. The same for all
     * three languages.
     */
    imageUrl: z.string().nullable(),
    fallbackBackground: QuoteFallbackBackgroundSchema,
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({
    id: 'Quote',
    description:
      'A quote for the dashboard, in Swedish, English and Finnish. organisationId=null means a system standard quote. Without imageUrl, fallbackBackground decides the background.',
    example: {
      id: '7d3a2e0e-2e8c-4b7a-9a6e-1f9d1e54b8f5',
      organisationId: UUID_EXAMPLE,
      text: {
        sv: 'Fall sju gånger, res dig åtta.',
        en: 'Fall seven times, stand up eight.',
        fi: 'Kaadu seitsemän kertaa, nouse kahdeksan.',
      },
      originalText: '七転び八起き',
      source: {
        sv: 'Japanskt ordspråk',
        en: 'Japanese proverb',
        fi: 'Japanilainen sananlasku',
      },
      imageUrl: null,
      fallbackBackground: 'standard',
      createdAt: '2026-12-16T10:00:00.000Z',
      updatedAt: '2026-12-16T10:00:00.000Z',
    },
  });
export type Quote = z.infer<typeof QuoteSchema>;

/** Optional text; the backend stores an empty string as null. */
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
const quoteText = z.string().trim().min(1).max(QUOTE_TEXT_MAX);

export const SaveQuoteSchema = z
  .object({
    /** Required in all three languages. */
    text: z.object({ sv: quoteText, en: quoteText, fi: quoteText }),
    originalText: optionalText(QUOTE_ORIGINAL_MAX),
    /** Optional, per language. */
    source: z
      .object({
        sv: optionalText(QUOTE_SOURCE_MAX),
        en: optionalText(QUOTE_SOURCE_MAX),
        fi: optionalText(QUOTE_SOURCE_MAX),
      })
      .optional(),
    fallbackBackground: QuoteFallbackBackgroundSchema,
  })
  .meta({
    id: 'SaveQuoteInput',
    description:
      'A quote to create or replace, in all three languages. Its background picture is set separately (PUT /api/quotes/:id/background).',
    example: {
      text: {
        sv: 'Fall sju gånger, res dig åtta.',
        en: 'Fall seven times, stand up eight.',
        fi: 'Kaadu seitsemän kertaa, nouse kahdeksan.',
      },
      originalText: '七転び八起き',
      source: { sv: 'Japanskt ordspråk', en: 'Japanese proverb', fi: 'Japanilainen sananlasku' },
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

/** A random quote for the dashboard, or null when there is none. */
export const RandomQuoteSchema = z.object({ quote: QuoteSchema.nullable() }).meta({
  id: 'RandomQuote',
  description:
    "A random quote: for a club member, from the club's own quotes together with the system quotes (only the club's own when it has turned the system quotes off and has some); for anyone else, a system quote. null when there is none.",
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

/** A club's quote settings. */
export const QuoteSettingsSchema = z
  .object({
    organisationId: z.uuid(),
    /** Whether the system standard quotes are drawn together with the club's own (default true). */
    includeSystemQuotes: z.boolean(),
  })
  .meta({
    id: 'QuoteSettings',
    description:
      "A club's quote settings. With includeSystemQuotes=false the dashboard draws only from the club's own quotes, as long as it has any.",
    example: { organisationId: UUID_EXAMPLE, includeSystemQuotes: true },
  });
export type QuoteSettings = z.infer<typeof QuoteSettingsSchema>;

export const QuoteSettingsQuerySchema = z
  .object({ organisationId: z.uuid() })
  .meta({ id: 'QuoteSettingsQuery', example: { organisationId: UUID_EXAMPLE } });
export type QuoteSettingsQuery = z.infer<typeof QuoteSettingsQuerySchema>;

export const SaveQuoteSettingsSchema = z
  .object({ includeSystemQuotes: z.boolean() })
  .meta({ id: 'SaveQuoteSettingsInput', example: { includeSystemQuotes: false } });
export type SaveQuoteSettingsInput = z.infer<typeof SaveQuoteSettingsSchema>;

/**
 * Quotes as a file, for moving them between clubs or environments: texts and
 * fallback background only, no pictures, no ids. Exported by
 * `GET /api/quotes/export`; its quotes are imported in batches by
 * `POST /api/quotes/import`.
 */
export const QUOTE_FILE_FORMAT = 'taidohub-quotes';
/** At most this many quotes in one file. */
export const QUOTE_FILE_MAX = 500;
/** At most this many quotes in one import request (the web app sends a file in batches). */
export const QUOTE_IMPORT_BATCH = 50;

export const QuoteFileSchema = z
  .object({
    format: z.literal(QUOTE_FILE_FORMAT),
    version: z.literal(1),
    exportedAt: z.iso.datetime(),
    quotes: z.array(SaveQuoteSchema).max(QUOTE_FILE_MAX),
  })
  .meta({
    id: 'QuoteFile',
    description:
      'Quotes as a JSON file: each in Swedish, English and Finnish, with source, original text and fallback background. No pictures and no ids.',
    example: {
      format: QUOTE_FILE_FORMAT,
      version: 1,
      exportedAt: '2026-12-16T20:00:00.000Z',
      quotes: [
        {
          text: {
            sv: 'Fall sju gånger, res dig åtta.',
            en: 'Fall seven times, stand up eight.',
            fi: 'Kaadu seitsemän kertaa, nouse kahdeksan.',
          },
          originalText: '七転び八起き',
          source: { sv: 'Japanskt ordspråk', en: 'Japanese proverb', fi: null },
          fallbackBackground: 'standard',
        },
      ],
    },
  });
export type QuoteFile = z.infer<typeof QuoteFileSchema>;

export const ImportQuotesSchema = z
  .object({ quotes: z.array(SaveQuoteSchema).min(1).max(QUOTE_IMPORT_BATCH) })
  .meta({
    id: 'ImportQuotesInput',
    description:
      "A batch of a quote file's quotes to add to the scope. A quote whose three texts are the same as an existing one's (or an earlier one's in the batch) is skipped.",
  });
export type ImportQuotesInput = z.infer<typeof ImportQuotesSchema>;

export const ImportQuotesResultSchema = z
  .object({
    imported: z.number().int().min(0),
    /** Quotes left out because the same texts were already there. */
    skipped: z.number().int().min(0),
  })
  .meta({ id: 'ImportQuotesResult', example: { imported: 4, skipped: 1 } });
export type ImportQuotesResult = z.infer<typeof ImportQuotesResultSchema>;
