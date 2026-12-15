import { StreamableFile } from '@nestjs/common';

import type { Response } from 'express';

/**
 * Sends a belt picture. Its URL carries its version, so it is cached for good.
 * The policy sandboxes the picture when opened on its own: an SVG can't run
 * anything even if a check let something through.
 */
export function sendBeltImage(
  res: Response,
  image: { contentType: string; data: Buffer },
  visibility: 'public' | 'private',
): StreamableFile {
  res.set({
    'Content-Type': image.contentType,
    'Cache-Control': `${visibility}, max-age=31536000, immutable`,
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': 'inline',
  });
  return new StreamableFile(image.data);
}
