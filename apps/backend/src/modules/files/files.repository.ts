import { Inject, Injectable } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';

import {
  DRIZZLE,
  type DrizzleDb,
  type DrizzleExecutor,
} from '../../infrastructure/database/client.js';
import {
  storedFiles,
  type DbStoredFile,
  type NewDbStoredFile,
} from '../../infrastructure/database/schema/index.js';

/** The only place `stored_files` is read or written. */
@Injectable()
export class FilesRepository {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {}

  async insert(values: NewDbStoredFile, tx?: DrizzleExecutor): Promise<DbStoredFile> {
    const [row] = await (tx ?? this.db).insert(storedFiles).values(values).returning();
    return row!;
  }

  async findById(id: string, tx?: DrizzleExecutor): Promise<DbStoredFile | null> {
    const rows = await (tx ?? this.db)
      .select()
      .from(storedFiles)
      .where(eq(storedFiles.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async findByIds(ids: string[], tx?: DrizzleExecutor): Promise<DbStoredFile[]> {
    if (ids.length === 0) return [];
    return (tx ?? this.db).select().from(storedFiles).where(inArray(storedFiles.id, ids));
  }

  /** Deletes the row; returns it, or null when there was none. */
  async delete(id: string, tx?: DrizzleExecutor): Promise<DbStoredFile | null> {
    const rows = await (tx ?? this.db)
      .delete(storedFiles)
      .where(eq(storedFiles.id, id))
      .returning();
    return rows[0] ?? null;
  }
}
