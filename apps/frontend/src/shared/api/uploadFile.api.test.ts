import { describe, expect, it, vi } from 'vitest';

vi.mock('./httpClient.js', () => ({ httpClient: vi.fn().mockResolvedValue({ ok: true }) }));

import { httpClient } from './httpClient.js';
import { uploadFile } from './uploadFile.js';

describe('uploadFile', () => {
  it('sends the file itself, as its own type, with its name', async () => {
    const file = new File(['png'], 'bälte 1.png', { type: 'image/png' });
    await expect(uploadFile('/api/ranks/r1/image', file)).resolves.toEqual({ ok: true });
    expect(httpClient).toHaveBeenCalledWith('/api/ranks/r1/image', {
      method: 'PUT',
      rawBody: file,
      headers: {
        'Content-Type': 'image/png',
        Accept: 'application/json',
        'X-File-Name': 'b%C3%A4lte%201.png',
      },
    });
  });
});
