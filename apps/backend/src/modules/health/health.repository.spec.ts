import { describe, expect, it, vi } from 'vitest';

import { HealthRepository } from './health.repository.js';

import type { DrizzleDb } from '../../infrastructure/database/client.js';

const repoWith = (execute: () => Promise<unknown>) =>
  new HealthRepository({ execute: vi.fn(execute) } as unknown as DrizzleDb);

describe('HealthRepository.ping', () => {
  it('is true when the database answers', async () => {
    await expect(repoWith(async () => [{ '?column?': 1 }]).ping()).resolves.toBe(true);
  });

  it('is false when the query fails', async () => {
    await expect(
      repoWith(async () => {
        throw new Error('could not write: No space left on device');
      }).ping(),
    ).resolves.toBe(false);
  });

  it('is false when the database does not answer within two seconds', async () => {
    vi.useFakeTimers();
    const pending = repoWith(() => new Promise(() => {})).ping();
    await vi.advanceTimersByTimeAsync(2001);
    await expect(pending).resolves.toBe(false);
    vi.useRealTimers();
  });
});
