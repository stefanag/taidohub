export type {
  Quote,
  QuoteClub,
  QuoteFallbackBackground,
  QuoteLang,
  QuoteScopeQuery,
  SaveQuoteInput,
} from '@repo/contracts/quotes';
export { QUOTE_LANGS } from '@repo/contracts/quotes';
export { quoteLangOf } from './lib/lang.js';

export {
  quoteClubsQueryOptions,
  quoteKeys,
  quotesQueryOptions,
  randomQuoteQueryOptions,
  useDeleteQuote,
  useSaveQuote,
} from './lib/hooks.js';

export { QuoteBackground, type QuoteBackgroundProps } from './ui/QuoteBackground.js';
export { QuoteFace, type QuoteFaceProps } from './ui/QuoteFace.js';
