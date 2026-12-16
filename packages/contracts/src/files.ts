import { z } from 'zod';

/**
 * Uploaded files.
 *
 * Every upload has a purpose. The purpose decides which types are allowed,
 * how large a file may be, and whether the file is public (served as is by
 * the web server at `/files/<id>.<ext>`, no sign-in) or private (read only
 * through `GET /api/files/:id`, with a session and the purpose's permission).
 * The backend adds who may upload, replace and read; the web app uses the
 * types and size here to refuse a wrong file before it is sent.
 *
 * Files are uploaded through the endpoint of what they belong to (for
 * example `PUT /api/ranks/:id/image`), with the file itself as the request
 * body and its type as `Content-Type`.
 */

export const FILE_VISIBILITIES = ['public', 'private'] as const;
export type FileVisibility = (typeof FILE_VISIBILITIES)[number];

/** The image types the web app can show. SVG is checked for scripts and outside links. */
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'] as const;

export interface FilePurposePolicy {
  /** Allowed `Content-Type`s; the file's first bytes must match. */
  types: readonly string[];
  /** Largest allowed file, in bytes. */
  maxBytes: number;
  visibility: FileVisibility;
}

export const FILE_PURPOSES = {
  /**
   * A belt rank's or a shogo title's belt picture, shown in the belt catalog,
   * on the public rank page and on the dashboard.
   */
  'belt-image': { types: IMAGE_TYPES, maxBytes: 1024 * 1024, visibility: 'public' },
  /** A quote's background picture; seen only by signed-in users. No SVG: it is a photo. */
  'quote-background': {
    types: ['image/png', 'image/jpeg', 'image/webp'],
    maxBytes: 2 * 1024 * 1024,
    visibility: 'private',
  },
} as const satisfies Record<string, FilePurposePolicy>;

export type FilePurpose = keyof typeof FILE_PURPOSES;
export const FilePurposeSchema = z.enum(Object.keys(FILE_PURPOSES) as [FilePurpose]);

/** The file name extension a file of this type is stored and served with. */
export const FILE_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

export const StoredFileSchema = z
  .object({
    id: z.string().uuid(),
    purpose: FilePurposeSchema,
    visibility: z.enum(FILE_VISIBILITIES),
    contentType: z.string(),
    sizeBytes: z.number().int().nonnegative(),
    /** The name the file had on the uploader's device; null when not given. */
    originalName: z.string().nullable(),
    /** Where to read it: `/files/<id>.<ext>` when public, `/api/files/<id>` when private. */
    url: z.string(),
    createdAt: z.string(),
  })
  .meta({
    id: 'StoredFile',
    description: 'An uploaded file. The bytes live on the file area, not in the database.',
    example: {
      id: '0b6f8a52-3f41-4d47-9a39-3a0f6f7b2c11',
      purpose: 'belt-image',
      visibility: 'public',
      contentType: 'image/png',
      sizeBytes: 18234,
      originalName: 'shodan.png',
      url: '/files/0b6f8a52-3f41-4d47-9a39-3a0f6f7b2c11.png',
      createdAt: '2026-12-15T10:00:00.000Z',
    },
  });
export type StoredFile = z.infer<typeof StoredFileSchema>;

/** Path of a public file, as the web server serves it. */
export function publicFilePath(id: string, contentType: string): string {
  const ext = FILE_EXTENSIONS[contentType];
  return ext ? `/files/${id}.${ext}` : `/files/${id}`;
}

/** Whether a file the user picked is allowed for the purpose, before it is sent. */
export function checkFileForPurpose(
  purpose: FilePurpose,
  file: { type: string; size: number },
): 'ok' | 'wrongType' | 'tooLarge' {
  const policy: FilePurposePolicy = FILE_PURPOSES[purpose];
  if (!policy.types.includes(file.type)) return 'wrongType';
  if (file.size > policy.maxBytes) return 'tooLarge';
  return 'ok';
}
