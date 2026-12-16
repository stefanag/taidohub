import { describe, expect, it, vi } from 'vitest';

vi.mock('@/shared/api', async (orig) => {
  const actual = await orig<typeof import('@/shared/api')>();
  return { ...actual, httpClient: vi.fn() };
});

import { getAttention } from './attention.api.js';

import { httpClient } from '@/shared/api';

describe('getAttention', () => {
  it('reads and checks the attention summary', async () => {
    vi.mocked(httpClient).mockResolvedValue({
      items: [{ kind: 'joinRequests', count: 2, href: '/dashboard#join-requests', date: null }],
    });
    await expect(getAttention()).resolves.toEqual({
      items: [{ kind: 'joinRequests', count: 2, href: '/dashboard#join-requests', date: null }],
    });
    expect(httpClient).toHaveBeenCalledWith('/api/dashboard/attention');
  });

  it('refuses an unknown kind', async () => {
    vi.mocked(httpClient).mockResolvedValue({
      items: [{ kind: 'somethingElse', count: 1, href: '/', date: null }],
    });
    await expect(getAttention()).rejects.toThrow();
  });
});
