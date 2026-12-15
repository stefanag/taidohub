import { describe, expect, it, vi } from 'vitest';

import { type DrizzleDb } from '../../infrastructure/database/client.js';

import { FilesRepository } from './files.repository.js';

/**
 * A chainable fake of the few Drizzle builder calls the repository makes;
 * the SQL itself is covered by the e2e suite against real Postgres.
 */
function fakeDb(result: unknown[]) {
  const chain: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const name of ['insert', 'values', 'select', 'from', 'where', 'delete']) {
    chain[name] = vi.fn(() => chain);
  }
  chain.limit = vi.fn(async () => result);
  chain.returning = vi.fn(async () => result);
  // `select().from().where()` without limit is awaited directly.
  (chain as unknown as PromiseLike<unknown>).then = ((resolve: (v: unknown) => unknown) =>
    resolve(result)) as never;
  return { db: chain as unknown as DrizzleDb, chain };
}

describe('FilesRepository', () => {
  const row = { id: 'f1', purpose: 'belt-image' };

  it('insert returns the inserted row', async () => {
    const { db, chain } = fakeDb([row]);
    await expect(new FilesRepository(db).insert(row as never)).resolves.toBe(row);
    expect(chain.values).toHaveBeenCalledWith(row);
  });

  it('findById returns the row or null', async () => {
    await expect(new FilesRepository(fakeDb([row]).db).findById('f1')).resolves.toBe(row);
    await expect(new FilesRepository(fakeDb([]).db).findById('f1')).resolves.toBeNull();
  });

  it('findByIds asks nothing for no ids', async () => {
    const { db, chain } = fakeDb([row]);
    await expect(new FilesRepository(db).findByIds([])).resolves.toEqual([]);
    expect(chain.select).not.toHaveBeenCalled();
  });

  it('delete returns the deleted row or null', async () => {
    await expect(new FilesRepository(fakeDb([row]).db).delete('f1')).resolves.toBe(row);
    await expect(new FilesRepository(fakeDb([]).db).delete('f1')).resolves.toBeNull();
  });
});
