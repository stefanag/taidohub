import { Injectable } from '@nestjs/common';
import { type AttentionItem, type AttentionSummary } from '@repo/contracts/dashboard';

import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { ClubJoinRequestsService } from '../club-join-requests/club-join-requests.service.js';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service.js';
import { GradingEventsService } from '../grading-events/grading-events.service.js';
import { GradingProtocolsService } from '../grading-events/grading-protocols.service.js';
import { PendingOperationsService } from '../pending-operations/pending-operations.service.js';

/**
 * What needs the caller's attention, for the dashboard
 * (docs/superpowers/plans/2026-12-16-dashboard-and-quotes.md). Each count
 * comes from the owning module's own service, which already scopes it to
 * what the caller may see and act on; this service only adds them up. Only
 * counts and links leave here, never names.
 */
@Injectable()
export class DashboardService {
  constructor(
    private readonly flags: FeatureFlagsService,
    private readonly joinRequests: ClubJoinRequestsService,
    private readonly pendingOperations: PendingOperationsService,
    private readonly gradings: GradingEventsService,
    private readonly protocols: GradingProtocolsService,
  ) {}

  async attention(actor: AuthenticatedUser): Promise<AttentionSummary> {
    const [joinOn, gradingsOn] = await Promise.all([
      this.flags.isEnabled('club-join-requests'),
      this.flags.isEnabled('grading-events'),
    ]);
    const [requests, operations, protocols, conditions, next] = await Promise.all([
      joinOn ? this.joinRequests.pending(actor) : [],
      this.pendingOperations.listMine(actor, 'pending'),
      gradingsOn ? this.protocols.awaitingMyApproval(actor) : [],
      gradingsOn ? this.gradings.listConditions(actor, { scope: 'responsible' }) : [],
      gradingsOn ? this.gradings.next(actor) : { event: null },
    ]);

    const items: AttentionItem[] = [];
    const add = (
      kind: AttentionItem['kind'],
      count: number,
      href: string,
      date: string | null = null,
    ) => {
      if (count > 0) items.push({ kind, count, href, date });
    };
    add('joinRequests', requests.length, '/dashboard#join-requests');
    add('pendingOperations', operations.length, '/pending-operations');
    const protocolEvents = [...new Set(protocols.map((p) => p.eventId))];
    add(
      'protocolsToApprove',
      protocols.length,
      protocolEvents.length === 1 ? `/gradings/${protocolEvents[0]}` : '/gradings',
    );
    add('conditionsToFollowUp', conditions.length, '/gradings/conditions');
    const event = next.event;
    if (event?.canEnrolOthers) {
      add('upcomingGrading', event.enrolmentCount, `/gradings/${event.id}`, event.date);
    }
    return { items };
  }
}
