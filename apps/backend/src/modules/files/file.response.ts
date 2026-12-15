import { StreamableFile } from '@nestjs/common';

import type { Response } from 'express';
import type { Readable } from 'node:stream';

/**
 * Headers every stored file is sent with, by the app and by Caddy alike
 * (`deploy/hetzner/Caddyfile`, `/files/*`). A file never changes (a new
 * upload is a new id), so it is cached for good. The policy sandboxes a file
 * opened on its own: an SVG can't run anything even if a check let
 * something through.
 */
export function storedFileHeaders(visibility: 'public' | 'private'): Record<string, string> {
  return {
    'Cache-Control': `${visibility}, max-age=31536000, immutable`,
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    'X-Content-Type-Options': 'nosniff',
  };
}

/** Sends a stored file from the API. */
export function sendStoredFile(
  res: Response,
  file: { contentType: string; visibility: string; originalName: string | null },
  size: number,
  stream: Readable,
): StreamableFile {
  res.set(storedFileHeaders(file.visibility === 'public' ? 'public' : 'private'));
  return new StreamableFile(stream, {
    type: file.contentType,
    length: size,
    disposition: file.originalName
      ? `inline; filename*=UTF-8''${encodeURIComponent(file.originalName)}`
      : 'inline',
  });
}
