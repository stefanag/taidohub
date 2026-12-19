import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { DRIZZLE, type DrizzleDb } from '../../infrastructure/database/client.js';

/** How long the health check waits for the database before calling it unavailable. */
const PING_TIMEOUT_MS = 2000;

@Injectable()
export class HealthRepository {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {}

  /** Whether the database answers a trivial query within two seconds. */
  async ping(): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<false>((resolve) => {
      timer = setTimeout(() => resolve(false), PING_TIMEOUT_MS);
    });
    try {
      return await Promise.race([
        this.db.execute(sql`select 1`).then(() => true as const),
        timeout,
      ]);
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
}
