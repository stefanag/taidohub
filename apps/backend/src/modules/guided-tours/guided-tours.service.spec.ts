import { describe, expect, it, vi } from 'vitest';

import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';

import { type GuidedToursRepository } from './guided-tours.repository.js';
import { GuidedToursService } from './guided-tours.service.js';

const actor = { id: 'u1', role: 'user', memberships: [] } as unknown as AuthenticatedUser;
const row = {
  userId: 'u1',
  tourId: 'getting-started',
  version: 1,
  status: 'dismissed' as const,
  updatedAt: new Date('2026-12-11T18:00:00.000Z'),
};

function build() {
  const repo = { listForUser: vi.fn(async () => [row]), upsert: vi.fn(async () => row) };
  return { repo, service: new GuidedToursService(repo as unknown as GuidedToursRepository) };
}

describe('GuidedToursService', () => {
  it("lists only the actor's own outcomes", async () => {
    const { repo, service } = build();
    await expect(service.list(actor)).resolves.toEqual([
      {
        tourId: 'getting-started',
        version: 1,
        status: 'dismissed',
        updatedAt: '2026-12-11T18:00:00.000Z',
      },
    ]);
    expect(repo.listForUser).toHaveBeenCalledWith('u1');
  });

  it('records an outcome for the actor, never for another user', async () => {
    const { repo, service } = build();
    await service.set(actor, 'getting-started', { version: 1, status: 'dismissed' });
    expect(repo.upsert).toHaveBeenCalledWith('u1', 'getting-started', {
      version: 1,
      status: 'dismissed',
    });
  });
});
