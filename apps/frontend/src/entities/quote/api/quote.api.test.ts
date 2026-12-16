import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/shared/api', async (orig) => {
  const actual = await orig<typeof import('@/shared/api')>();
  return { ...actual, httpClient: vi.fn(), uploadFile: vi.fn() };
});

import { createQuote, getQuotes, getRandomQuote, setQuoteBackground } from './quote.api.js';

import { httpClient, uploadFile } from '@/shared/api';

const ROW = {
  id: '7d3a2e0e-2e8c-4b7a-9a6e-1f9d1e54b8f5',
  organisationId: null,
  lang: 'sv',
  text: 'Fall sju gånger, res dig åtta.',
  originalText: '七転び八起き',
  source: 'Japanskt ordspråk',
  imageUrl: '/api/files/0b6f8a52-3f41-4d47-9a39-3a0f6f7b2c11',
  fallbackBackground: 'standard',
  createdAt: '2026-12-16T10:00:00.000Z',
  updatedAt: '2026-12-16T10:00:00.000Z',
};

describe('quote API', () => {
  const http = vi.mocked(httpClient);
  beforeEach(() => http.mockReset());

  it('lists the system quotes or a club quotes, with absolute picture addresses', async () => {
    http.mockResolvedValue([ROW]);
    const [quote] = await getQuotes({ scope: 'system' });
    expect(http).toHaveBeenCalledWith('/api/quotes', { query: { scope: 'system' } });
    expect(quote!.imageUrl).toBe(`http://localhost:3001${ROW.imageUrl}`);
    await getQuotes({ organisationId: 'org' });
    expect(http).toHaveBeenLastCalledWith('/api/quotes', { query: { organisationId: 'org' } });
  });

  it('creates in the scope', async () => {
    http.mockResolvedValue({ ...ROW, imageUrl: null });
    const input = { lang: 'sv' as const, text: 't', fallbackBackground: 'gradient' as const };
    await createQuote({ organisationId: 'org' }, input);
    expect(http).toHaveBeenCalledWith('/api/quotes', {
      method: 'POST',
      query: { organisationId: 'org' },
      body: input,
    });
  });

  it('gives null when there is no quote in the language', async () => {
    http.mockResolvedValue({ quote: null });
    await expect(getRandomQuote('fi')).resolves.toBeNull();
    expect(http).toHaveBeenCalledWith('/api/quotes/random', { query: { lang: 'fi' } });
  });

  it('uploads a background picture to the quote', async () => {
    vi.mocked(uploadFile).mockResolvedValue(ROW);
    const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
    await setQuoteBackground(ROW.id, file);
    expect(uploadFile).toHaveBeenCalledWith(`/api/quotes/${ROW.id}/background`, file);
  });
});
