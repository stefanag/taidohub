import { QUOTE_LANGS, type QuoteLang } from '@repo/contracts/quotes';

/** The interface language as a quote language (Swedish when it is none of them). */
export function quoteLangOf(language: string | undefined): QuoteLang {
  const short = (language ?? '').slice(0, 2);
  return (QUOTE_LANGS as readonly string[]).includes(short) ? (short as QuoteLang) : 'sv';
}
