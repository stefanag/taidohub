import { describe, expect, it } from 'vitest';

import { FILE_PURPOSES } from '../files.js';
import {
  QuoteSchema,
  QuoteScopeQuerySchema,
  ImportQuotesSchema,
  QuoteFileSchema,
  QuoteSettingsSchema,
  SaveQuoteSchema,
  SaveQuoteSettingsSchema,
} from '../quotes.js';

describe('quotes contract', () => {
  it('round-trips the Quote example', () => {
    const example = QuoteSchema.meta()?.example;
    expect(QuoteSchema.parse(example)).toEqual(example);
  });

  const texts = { sv: 'Fall', en: 'Fall', fi: 'Kaadu' };

  it('accepts the SaveQuoteInput example and trims the texts', () => {
    expect(SaveQuoteSchema.parse(SaveQuoteSchema.meta()?.example).text.sv).toBe(
      'Fall sju gånger, res dig åtta.',
    );
    expect(
      SaveQuoteSchema.parse({
        text: { ...texts, fi: '  Kaadu  ' },
        fallbackBackground: 'gradient',
      }).text.fi,
    ).toBe('Kaadu');
  });

  it('needs the text in all three languages', () => {
    const base = { fallbackBackground: 'gradient' };
    expect(SaveQuoteSchema.safeParse({ ...base, text: texts }).success).toBe(true);
    expect(SaveQuoteSchema.safeParse({ ...base, text: { ...texts, en: '   ' } }).success).toBe(
      false,
    );
    expect(SaveQuoteSchema.safeParse({ ...base, text: { sv: 'x', en: 'x' } }).success).toBe(false);
    expect(
      SaveQuoteSchema.safeParse({ ...base, text: { ...texts, sv: 'x'.repeat(301) } }).success,
    ).toBe(false);
  });

  it('takes the source per language, each optional', () => {
    const parsed = SaveQuoteSchema.parse({
      text: texts,
      source: { en: 'Zeami Motokiyo' },
      fallbackBackground: 'standard',
    });
    expect(parsed.source).toEqual({ en: 'Zeami Motokiyo' });
    expect(SaveQuoteSchema.safeParse({ text: texts, fallbackBackground: 'standard' }).success).toBe(
      true,
    );
  });

  it('round-trips the quote settings', () => {
    const example = QuoteSettingsSchema.meta()?.example;
    expect(QuoteSettingsSchema.parse(example)).toEqual(example);
    expect(SaveQuoteSettingsSchema.safeParse({ includeSystemQuotes: 'no' }).success).toBe(false);
  });

  it('asks for exactly one of organisationId and scope=system', () => {
    const org = 'c5a1d6f0-9f3a-4b2c-8d4e-6f7a8b9c0d1e';
    expect(QuoteScopeQuerySchema.safeParse({ organisationId: org }).success).toBe(true);
    expect(QuoteScopeQuerySchema.safeParse({ scope: 'system' }).success).toBe(true);
    expect(QuoteScopeQuerySchema.safeParse({}).success).toBe(false);
    expect(QuoteScopeQuerySchema.safeParse({ organisationId: org, scope: 'system' }).success).toBe(
      false,
    );
  });

  it('keeps quote backgrounds private photos of at most 2 MB', () => {
    expect(FILE_PURPOSES['quote-background']).toEqual({
      types: ['image/png', 'image/jpeg', 'image/webp'],
      maxBytes: 2 * 1024 * 1024,
      visibility: 'private',
    });
  });

  it('round-trips the quote file example, and refuses a file of another kind', () => {
    const example = QuoteFileSchema.meta()?.example;
    expect(QuoteFileSchema.parse(example)).toEqual(example);
    expect(QuoteFileSchema.safeParse({ ...(example as object), format: 'other' }).success).toBe(
      false,
    );
    expect(QuoteFileSchema.safeParse({ ...(example as object), version: 2 }).success).toBe(false);
  });

  it('takes an import batch of 1 to 50 complete quotes', () => {
    const quote = { text: texts, fallbackBackground: 'gradient' };
    expect(ImportQuotesSchema.safeParse({ quotes: [] }).success).toBe(false);
    expect(ImportQuotesSchema.safeParse({ quotes: Array(50).fill(quote) }).success).toBe(true);
    expect(ImportQuotesSchema.safeParse({ quotes: Array(51).fill(quote) }).success).toBe(false);
    expect(
      ImportQuotesSchema.safeParse({ quotes: [{ ...quote, text: { sv: 'x', en: 'x' } }] }).success,
    ).toBe(false);
  });
});
