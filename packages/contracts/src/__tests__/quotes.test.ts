import { describe, expect, it } from 'vitest';

import { FILE_PURPOSES } from '../files.js';
import { QuoteSchema, QuoteScopeQuerySchema, SaveQuoteSchema } from '../quotes.js';

describe('quotes contract', () => {
  it('round-trips the Quote example', () => {
    const example = QuoteSchema.meta()?.example;
    expect(QuoteSchema.parse(example)).toEqual(example);
  });

  it('accepts the SaveQuoteInput example and trims the text', () => {
    expect(SaveQuoteSchema.parse(SaveQuoteSchema.meta()?.example)).toMatchObject({ lang: 'sv' });
    expect(
      SaveQuoteSchema.parse({ lang: 'fi', text: '  Kaadu  ', fallbackBackground: 'gradient' }).text,
    ).toBe('Kaadu');
  });

  it('refuses an empty or too long quote and an unknown language', () => {
    const base = { lang: 'sv', fallbackBackground: 'gradient' };
    expect(SaveQuoteSchema.safeParse({ ...base, text: '   ' }).success).toBe(false);
    expect(SaveQuoteSchema.safeParse({ ...base, text: 'x'.repeat(301) }).success).toBe(false);
    expect(SaveQuoteSchema.safeParse({ ...base, lang: 'de', text: 'x' }).success).toBe(false);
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
});
