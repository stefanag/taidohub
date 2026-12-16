import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { type ClubJoinRequestsService } from '../club-join-requests/club-join-requests.service.js';
import { type FeatureFlagsService } from '../feature-flags/feature-flags.service.js';
import { type GradingEventsService } from '../grading-events/grading-events.service.js';
import { type GradingProtocolsService } from '../grading-events/grading-protocols.service.js';
import { type PendingOperationsService } from '../pending-operations/pending-operations.service.js';

import { DashboardService } from './dashboard.service.js';

const actor = { id: 'u-1' } as AuthenticatedUser;

describe('DashboardService.attention', () => {
  let flags: Record<string, boolean>;
  let joinRequests: { pending: ReturnType<typeof vi.fn> };
  let pendingOperations: { listMine: ReturnType<typeof vi.fn> };
  let gradings: { listConditions: ReturnType<typeof vi.fn>; next: ReturnType<typeof vi.fn> };
  let protocols: { awaitingMyApproval: ReturnType<typeof vi.fn> };
  let service: DashboardService;

  beforeEach(() => {
    flags = { 'club-join-requests': true, 'grading-events': true };
    joinRequests = { pending: vi.fn().mockResolvedValue([]) };
    pendingOperations = { listMine: vi.fn().mockResolvedValue([]) };
    gradings = {
      listConditions: vi.fn().mockResolvedValue([]),
      next: vi.fn().mockResolvedValue({ event: null }),
    };
    protocols = { awaitingMyApproval: vi.fn().mockResolvedValue([]) };
    service = new DashboardService(
      {
        isEnabled: vi.fn(async (code: string) => flags[code] ?? false),
      } as unknown as FeatureFlagsService,
      joinRequests as unknown as ClubJoinRequestsService,
      pendingOperations as unknown as PendingOperationsService,
      gradings as unknown as GradingEventsService,
      protocols as unknown as GradingProtocolsService,
    );
  });

  it('gives nothing when nothing needs attention', async () => {
    await expect(service.attention(actor)).resolves.toEqual({ items: [] });
  });

  it('counts each kind, in a fixed order, with where to handle it', async () => {
    joinRequests.pending.mockResolvedValue([{}, {}]);
    pendingOperations.listMine.mockResolvedValue([{}]);
    protocols.awaitingMyApproval.mockResolvedValue([
      { enrolmentId: 'e1', eventId: 'ev1' },
      { enrolmentId: 'e2', eventId: 'ev1' },
    ]);
    gradings.listConditions.mockResolvedValue([{}]);
    gradings.next.mockResolvedValue({
      event: { id: 'ev2', date: '2027-02-13', canEnrolOthers: true, enrolmentCount: 12 },
    });

    expect((await service.attention(actor)).items).toEqual([
      { kind: 'joinRequests', count: 2, href: '/dashboard#join-requests', date: null },
      { kind: 'pendingOperations', count: 1, href: '/pending-operations', date: null },
      { kind: 'protocolsToApprove', count: 2, href: '/gradings/ev1', date: null },
      { kind: 'conditionsToFollowUp', count: 1, href: '/gradings/conditions', date: null },
      { kind: 'upcomingGrading', count: 12, href: '/gradings/ev2', date: '2027-02-13' },
    ]);
    expect(pendingOperations.listMine).toHaveBeenCalledWith(actor, 'pending');
    expect(gradings.listConditions).toHaveBeenCalledWith(actor, { scope: 'responsible' });
  });

  it('links protocols in several gradings to the gradings list', async () => {
    protocols.awaitingMyApproval.mockResolvedValue([
      { enrolmentId: 'e1', eventId: 'ev1' },
      { enrolmentId: 'e2', eventId: 'ev2' },
    ]);
    expect((await service.attention(actor)).items[0]).toMatchObject({ href: '/gradings' });
  });

  it('counts the next grading only for someone who may enrol others', async () => {
    gradings.next.mockResolvedValue({
      event: { id: 'ev2', date: '2027-02-13', canEnrolOthers: false, enrolmentCount: 12 },
    });
    expect((await service.attention(actor)).items).toEqual([]);
  });

  it('asks nothing of a feature that is off', async () => {
    flags = {};
    await service.attention(actor);
    expect(joinRequests.pending).not.toHaveBeenCalled();
    expect(protocols.awaitingMyApproval).not.toHaveBeenCalled();
    expect(gradings.listConditions).not.toHaveBeenCalled();
    expect(gradings.next).not.toHaveBeenCalled();
    expect(pendingOperations.listMine).toHaveBeenCalled();
  });
});
