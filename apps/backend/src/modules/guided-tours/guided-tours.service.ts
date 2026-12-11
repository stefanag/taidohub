import { Injectable } from '@nestjs/common';
import type { SetTourStatusInput, TourId, UserTour } from '@repo/contracts/guided-tours';

import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';
import { type DbUserTour } from '../../infrastructure/database/schema/guided-tours.js';

import { GuidedToursRepository } from './guided-tours.repository.js';

const toContract = (row: DbUserTour): UserTour => ({
  tourId: row.tourId as TourId,
  version: row.version,
  status: row.status,
  updatedAt: row.updatedAt.toISOString(),
});

/**
 * The signed-in user's own tour outcomes. Every method is keyed on the
 * actor's id from the session, never on an id from the request, so there is
 * no row of someone else's to reach.
 */
@Injectable()
export class GuidedToursService {
  constructor(private readonly repo: GuidedToursRepository) {}

  async list(actor: AuthenticatedUser): Promise<UserTour[]> {
    return (await this.repo.listForUser(actor.id)).map(toContract);
  }

  async set(
    actor: AuthenticatedUser,
    tourId: TourId,
    input: SetTourStatusInput,
  ): Promise<UserTour> {
    return toContract(await this.repo.upsert(actor.id, tourId, input));
  }
}
