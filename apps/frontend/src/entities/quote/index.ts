export type {
  Quote,
  QuoteClub,
  QuoteFallbackBackground,
  QuoteLang,
  QuoteScopeQuery,
  QuoteSettings,
  QuoteSources,
  QuoteTexts,
  SaveQuoteInput,
} from '@repo/contracts/quotes';
export { QUOTE_LANGS } from '@repo/contracts/quotes';
export { quoteLangOf, quoteSource, quoteText } from './lib/lang.js';

export {
  quoteClubsQueryOptions,
  quoteKeys,
  quoteSettingsQueryOptions,
  quotesQueryOptions,
  randomQuoteQueryOptions,
  useDeleteQuote,
  useSaveQuote,
  useSaveQuoteSettings,
} from './lib/hooks.js';

export { QuoteBackground, type QuoteBackgroundProps } from './ui/QuoteBackground.js';
export { QuoteFace, type QuoteFaceProps } from './ui/QuoteFace.js';
