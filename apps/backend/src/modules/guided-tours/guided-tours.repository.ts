import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import { DRIZZLE, type DrizzleDb } from '../../infrastructure/database/client.js';
import { userTours, type DbUserTour } from '../../infrastructure/database/schema/guided-tours.js';

export interface UserTourFields {
  version: number;
  status: 'completed' | 'dismissed';
}

/** The only file of the module that touches Drizzle. */
@Injectable()
export class GuidedToursRepository {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {}

  listForUser(userId: string): Promise<DbUserTour[]> {
    return this.db
      .select()
      .from(userTours)
      .where(eq(userTours.userId, userId))
      .orderBy(userTours.tourId);
  }

  /** One row per user and tour: a later answer replaces the earlier one. */
  async upsert(userId: string, tourId: string, fields: UserTourFields): Promise<DbUserTour> {
    const values = { ...fields, updatedAt: new Date() };
    const [row] = await this.db
      .insert(userTours)
      .values({ userId, tourId, ...values })
      .onConflictDoUpdate({ target: [userTours.userId, userTours.tourId], set: values })
      .returning();
    return row!;
  }
}
