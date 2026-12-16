import { type QuoteFallbackBackground } from '@repo/contracts/quotes';
import * as React from 'react';

import ensoUrl from './enso.svg';

export interface QuoteBackgroundProps {
  /** The quote's own picture (absolute URL), or null. */
  imageUrl: string | null;
  fallback: QuoteFallbackBackground;
}

/**
 * The background behind a quote: its own picture, else the gradient or the
 * standard picture (an enso brush circle in gold on dark navy). A picture
 * that fails to load (a copy of production without private files, say)
 * shows the fallback instead. Fills its positioned parent; decorative.
 */
export function QuoteBackground({ imageUrl, fallback }: QuoteBackgroundProps): React.ReactElement {
  const [failed, setFailed] = React.useState<string | null>(null);
  const showImage = imageUrl !== null && failed !== imageUrl;
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden" data-testid="quote-background">
      {showImage ? (
        <img
          src={imageUrl}
          alt=""
          className="size-full object-cover"
          onError={() => setFailed(imageUrl)}
          data-kind="image"
        />
      ) : fallback === 'gradient' ? (
        <div
          className="size-full bg-[linear-gradient(160deg,#3b475c_0%,#1b3a6b_70%,#14305a_100%)]"
          data-kind="gradient"
        />
      ) : (
        <div className="relative size-full bg-[#14305a]" data-kind="standard">
          <div
            className="absolute -top-[12%] -right-[18%] aspect-square w-[95%] bg-secondary opacity-50"
            style={{
              maskImage: `url(${ensoUrl})`,
              WebkitMaskImage: `url(${ensoUrl})`,
              maskSize: 'contain',
              WebkitMaskSize: 'contain',
              maskRepeat: 'no-repeat',
              WebkitMaskRepeat: 'no-repeat',
            }}
          />
        </div>
      )}
    </div>
  );
}
