import { describe, expect, it, vi } from 'vitest';

vi.mock('@/shared/api', async (orig) => {
  const actual = await orig<typeof import('@/shared/api')>();
  return { ...actual, httpClient: vi.fn() };
});

import { fetchServerBuild } from './server-build.api.js';

import { httpClient } from '@/shared/api';

const HEALTH = {
  status: 'ok',
  database: 'ok',
  uptime: 12.5,
  version: '2026-12-18.3f9a1c2',
  commit: '3f9a1c2e5b7d4a6c8e0f1a2b3c4d5e6f7a8b9c0d',
  commitDate: '2026-12-18',
  environment: 'staging',
  deployedAt: '2026-12-18T09:42:10Z',
};

describe('fetchServerBuild', () => {
  it('reads and checks the health response', async () => {
    vi.mocked(httpClient).mockResolvedValue(HEALTH);
    await expect(fetchServerBuild()).resolves.toEqual(HEALTH);
    expect(httpClient).toHaveBeenCalledWith('/api/health');
  });

  it('refuses a response from an older server without build info', async () => {
    vi.mocked(httpClient).mockResolvedValue({ status: 'ok', uptime: 1, version: '0.0.0' });
    await expect(fetchServerBuild()).rejects.toThrow();
  });
});
