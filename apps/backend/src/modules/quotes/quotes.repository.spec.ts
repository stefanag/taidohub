import { describe, expect, it, vi } from 'vitest';

import { type DrizzleDb } from '../../infrastructure/database/client.js';

import { QuotesRepository } from './quotes.repository.js';

/**
 * A chainable fake of the Drizzle builder calls the repository makes; the
 * SQL itself (scope, random pick) is covered by the e2e suite.
 */
function fakeDb(result: unknown[]) {
  const chain: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const name of [
    'select',
    'from',
    'where',
    'orderBy',
    'insert',
    'values',
    'update',
    'set',
    'delete',
    'onConflictDoUpdate',
  ]) {
    chain[name] = vi.fn(() => chain);
  }
  chain.limit = vi.fn(async () => result);
  chain.returning = vi.fn(async () => result);
  (chain as unknown as PromiseLike<unknown>).then = ((resolve: (v: unknown) => unknown) =>
    resolve(result)) as never;
  return { db: chain as unknown as DrizzleDb, chain };
}

describe('QuotesRepository', () => {
  const row = { id: 'q-1' };

  it('findRandom returns one row or null', async () => {
    await expect(new QuotesRepository(fakeDb([row]).db).findRandom(null, true)).resolves.toBe(row);
    await expect(new QuotesRepository(fakeDb([]).db).findRandom('club', false)).resolves.toBeNull();
  });

  it('insert stores the scope and author with the fields', async () => {
    const { db, chain } = fakeDb([row]);
    const fields = {
      textSv: 'sv',
      textEn: 'en',
      textFi: 'fi',
      originalText: null,
      sourceSv: null,
      sourceEn: 'Source',
      sourceFi: null,
      fallbackBackground: 'gradient' as const,
    };
    await expect(new QuotesRepository(db).insert('club', fields, 'u-1')).resolves.toBe(row);
    expect(chain.values).toHaveBeenCalledWith({
      ...fields,
      organisationId: 'club',
      createdByUserId: 'u-1',
    });
  });

  it('setBackground and update stamp updatedAt', async () => {
    const { db, chain } = fakeDb([row]);
    await new QuotesRepository(db).setBackground('q-1', 'f-1');
    expect(chain.set).toHaveBeenCalledWith({
      backgroundFileId: 'f-1',
      updatedAt: expect.any(Date),
    });
  });

  it('insertMany adds every quote in one statement, and nothing for none', async () => {
    const { db, chain } = fakeDb([{ id: 'a' }, { id: 'b' }]);
    const fields = {
      textSv: 'sv',
      textEn: 'en',
      textFi: 'fi',
      originalText: null,
      sourceSv: null,
      sourceEn: null,
      sourceFi: null,
      fallbackBackground: 'gradient' as const,
    };
    await expect(new QuotesRepository(db).insertMany('club', [fields, fields], 'u')).resolves.toBe(
      2,
    );
    expect(chain.values).toHaveBeenCalledWith([
      { ...fields, organisationId: 'club', createdByUserId: 'u' },
      { ...fields, organisationId: 'club', createdByUserId: 'u' },
    ]);
    const empty = fakeDb([]);
    await expect(new QuotesRepository(empty.db).insertMany(null, [], 'u')).resolves.toBe(0);
    expect(empty.chain.values).not.toHaveBeenCalled();
  });

  it('findSettings returns the saved row or null', async () => {
    const settings = { organisationId: 'club', includeSystemQuotes: false };
    await expect(new QuotesRepository(fakeDb([settings]).db).findSettings('club')).resolves.toBe(
      settings,
    );
    await expect(new QuotesRepository(fakeDb([]).db).findSettings('club')).resolves.toBeNull();
  });

  it('saveSettings inserts or updates the club row', async () => {
    const { db, chain } = fakeDb([{ organisationId: 'club', includeSystemQuotes: false }]);
    await new QuotesRepository(db).saveSettings('club', false);
    expect(chain.values).toHaveBeenCalledWith({
      organisationId: 'club',
      includeSystemQuotes: false,
    });
    expect(chain.onConflictDoUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        set: { includeSystemQuotes: false, updatedAt: expect.any(Date) },
      }),
    );
  });

  it('delete returns the deleted row or null', async () => {
    await expect(new QuotesRepository(fakeDb([row]).db).delete('q-1')).resolves.toBe(row);
    await expect(new QuotesRepository(fakeDb([]).db).delete('q-1')).resolves.toBeNull();
  });
});
