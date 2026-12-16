import { type QuoteFallbackBackground } from '@repo/contracts/quotes';
import * as React from 'react';

import { QuoteBackground } from './QuoteBackground.js';

import { cn } from '@/shared/lib/utils';

export interface QuoteFaceProps {
  text: string;
  originalText: string | null;
  source: string | null;
  imageUrl: string | null;
  fallbackBackground: QuoteFallbackBackground;
  /** A small line above the quote, e.g. who it is from. */
  eyebrow?: React.ReactNode;
  /** Controls under the source, e.g. a "new quote" button. */
  footer?: React.ReactNode;
  className?: string;
  size?: 'card' | 'preview';
}

/**
 * A quote over its background, with a dark scrim at the foot so the white
 * text stays readable on any picture. Used by the dashboard card and by the
 * editor's preview.
 */
export function QuoteFace({
  text,
  originalText,
  source,
  imageUrl,
  fallbackBackground,
  eyebrow,
  footer,
  className,
  size = 'card',
}: QuoteFaceProps): React.ReactElement {
  const preview = size === 'preview';
  return (
    <figure
      className={cn(
        'relative m-0 flex flex-col justify-end overflow-hidden rounded-xl text-white',
        className,
      )}
    >
      <QuoteBackground imageUrl={imageUrl} fallback={fallbackBackground} />
      <div
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(180deg,rgba(10,20,40,0)_25%,rgba(10,20,40,0.8)_100%)]"
      />
      <div className={cn('relative flex flex-col', preview ? 'gap-1.5 p-4' : 'gap-3 p-6')}>
        {eyebrow ? (
          <p className="m-0 font-label text-[11px] tracking-[0.2em] text-[#ffdf93] uppercase">
            {eyebrow}
          </p>
        ) : null}
        {originalText ? (
          <p
            lang="ja"
            className={cn('japanese-text m-0 font-bold', preview ? 'text-lg' : 'text-3xl')}
          >
            {originalText}
          </p>
        ) : null}
        <blockquote
          className={cn('m-0 font-serif italic leading-snug', preview ? 'text-base' : 'text-xl')}
        >
          ”{text}”
        </blockquote>
        {source ? (
          <figcaption className="text-sm text-surface-variant">— {source}</figcaption>
        ) : null}
        {footer}
      </div>
    </figure>
  );
}
