import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/shared/api', async (orig) => {
  const actual = await orig<typeof import('@/shared/api')>();
  return { ...actual, httpClient: vi.fn(), uploadFile: vi.fn() };
});

import {
  createQuote,
  getQuoteSettings,
  getQuotes,
  getRandomQuote,
  saveQuoteSettings,
  setQuoteBackground,
} from './quote.api.js';

import { httpClient, uploadFile } from '@/shared/api';

const ROW = {
  id: '7d3a2e0e-2e8c-4b7a-9a6e-1f9d1e54b8f5',
  organisationId: null,
  text: {
    sv: 'Fall sju gånger, res dig åtta.',
    en: 'Fall seven times, stand up eight.',
    fi: 'Kaadu seitsemän kertaa, nouse kahdeksan.',
  },
  originalText: '七転び八起き',
  source: { sv: 'Japanskt ordspråk', en: 'Japanese proverb', fi: null },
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
    const input = {
      text: { sv: 't', en: 't', fi: 't' },
      fallbackBackground: 'gradient' as const,
    };
    await createQuote({ organisationId: 'org' }, input);
    expect(http).toHaveBeenCalledWith('/api/quotes', {
      method: 'POST',
      query: { organisationId: 'org' },
      body: input,
    });
  });

  it('gives the random quote in all languages, or null when there is none', async () => {
    http.mockResolvedValue({ quote: ROW });
    expect((await getRandomQuote())?.text.fi).toBe(ROW.text.fi);
    expect(http).toHaveBeenCalledWith('/api/quotes/random');
    http.mockResolvedValue({ quote: null });
    await expect(getRandomQuote()).resolves.toBeNull();
  });

  it("reads and saves a club's settings", async () => {
    const org = 'c5a1d6f0-9f3a-4b2c-8d4e-6f7a8b9c0d1e';
    http.mockResolvedValue({ organisationId: org, includeSystemQuotes: true });
    await expect(getQuoteSettings(org)).resolves.toEqual({
      organisationId: org,
      includeSystemQuotes: true,
    });
    expect(http).toHaveBeenCalledWith('/api/quotes/settings', { query: { organisationId: org } });
    http.mockResolvedValue({ organisationId: org, includeSystemQuotes: false });
    await saveQuoteSettings(org, false);
    expect(http).toHaveBeenLastCalledWith('/api/quotes/settings', {
      method: 'PUT',
      query: { organisationId: org },
      body: { includeSystemQuotes: false },
    });
  });

  it('uploads a background picture to the quote', async () => {
    vi.mocked(uploadFile).mockResolvedValue(ROW);
    const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
    await setQuoteBackground(ROW.id, file);
    expect(uploadFile).toHaveBeenCalledWith(`/api/quotes/${ROW.id}/background`, file);
  });
});
