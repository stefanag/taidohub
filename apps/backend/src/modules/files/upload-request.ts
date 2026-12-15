import type { Upload } from './files.service.js';
import type { Request } from 'express';

/**
 * Reads an upload from a request whose body is the file itself: its type
 * from `Content-Type`, its bytes from the raw body (see `upload-http.ts`)
 * and its name, if the client sent one, URL-encoded in `X-File-Name`.
 */
export function uploadFromRequest(req: Request): Upload {
  const name = req.headers['x-file-name'];
  let originalName: string | null = null;
  if (typeof name === 'string' && name.length > 0) {
    try {
      originalName = decodeURIComponent(name);
    } catch {
      originalName = null;
    }
  }
  return { contentType: req.headers['content-type'], body: req.body, originalName };
}
