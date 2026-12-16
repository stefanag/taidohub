import { QUOTE_LANGS, type Quote, type QuoteLang } from '@repo/contracts/quotes';

/** The interface language as a quote language (Swedish when it is none of them). */
export function quoteLangOf(language: string | undefined): QuoteLang {
  const short = (language ?? '').slice(0, 2);
  return (QUOTE_LANGS as readonly string[]).includes(short) ? (short as QuoteLang) : 'sv';
}

/** The quote's text in the language. */
export function quoteText(quote: Pick<Quote, 'text'>, lang: QuoteLang): string {
  return quote.text[lang];
}

/**
 * The quote's source in the language; when it has none there, the English
 * source, then any other. null when it has no source at all.
 */
export function quoteSource(quote: Pick<Quote, 'source'>, lang: QuoteLang): string | null {
  for (const l of [lang, 'en', ...QUOTE_LANGS] as const) {
    if (quote.source[l]) return quote.source[l];
  }
  return null;
}
