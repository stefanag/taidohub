import { describe, expect, it } from 'vitest';

import { checkFileForPurpose, FILE_PURPOSES, publicFilePath, StoredFileSchema } from '../files.js';

describe('files contract', () => {
  it('round-trips the StoredFile example', () => {
    const example = StoredFileSchema.meta()?.example;
    expect(StoredFileSchema.parse(example)).toEqual(example);
  });

  it('belt pictures are public images of at most 1 MB', () => {
    expect(FILE_PURPOSES['belt-image']).toMatchObject({
      visibility: 'public',
      maxBytes: 1024 * 1024,
    });
    expect(FILE_PURPOSES['belt-image'].types).toContain('image/svg+xml');
  });

  it('checks a picked file against the purpose', () => {
    expect(checkFileForPurpose('belt-image', { type: 'image/png', size: 10 })).toBe('ok');
    expect(checkFileForPurpose('belt-image', { type: 'image/gif', size: 10 })).toBe('wrongType');
    expect(checkFileForPurpose('belt-image', { type: 'image/png', size: 2 * 1024 * 1024 })).toBe(
      'tooLarge',
    );
  });

  it('builds the public path with the extension the web server serves it with', () => {
    expect(publicFilePath('abc', 'image/jpeg')).toBe('/files/abc.jpg');
    expect(publicFilePath('abc', 'image/svg+xml')).toBe('/files/abc.svg');
    expect(publicFilePath('abc', 'application/octet-stream')).toBe('/files/abc');
  });
});
