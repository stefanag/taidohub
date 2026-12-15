import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { type ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type Env } from '../../config/env.schema.js';
import { type AppAbility } from '../../infrastructure/ability/ability.types.js';

import { FILE_PURPOSE_RULES } from './file-purposes.js';
import { type FilesRepository } from './files.repository.js';
import { FilesService } from './files.service.js';

import type { DbStoredFile } from '../../infrastructure/database/schema/index.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const ability = {} as AppAbility;

function repoStub() {
  const rows = new Map<string, DbStoredFile>();
  return {
    rows,
    insert: vi.fn(async (values: Partial<DbStoredFile>) => {
      const row = { createdAt: new Date(), ...values } as DbStoredFile;
      rows.set(row.id, row);
      return row;
    }),
    findById: vi.fn(async (id: string) => rows.get(id) ?? null),
    findByIds: vi.fn(async (ids: string[]) => ids.flatMap((id) => rows.get(id) ?? [])),
    delete: vi.fn(async (id: string) => {
      const row = rows.get(id) ?? null;
      rows.delete(id);
      return row;
    }),
  };
}

describe('FilesService', () => {
  let dir: string;
  let repo: ReturnType<typeof repoStub>;
  let service: FilesService;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'files-'));
    repo = repoStub();
    const config = { get: () => dir } as unknown as ConfigService<Env, true>;
    service = new FilesService(repo as unknown as FilesRepository, config);
    await service.onModuleInit();
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const storePng = (link = vi.fn(async () => 'linked')) =>
    service.store(
      'belt-image',
      { contentType: 'image/png', body: PNG, originalName: 'C:\\fakepath\\shodan.png' },
      'u1',
      link,
    );

  it('writes a public file under public/ and records it', async () => {
    const link = vi.fn(async () => 'linked');
    const { file, linked } = await storePng(link);

    expect(linked).toBe('linked');
    expect(link).toHaveBeenCalledWith(file);
    expect(file).toMatchObject({
      purpose: 'belt-image',
      visibility: 'public',
      contentType: 'image/png',
      sizeBytes: PNG.length,
      originalName: 'shodan.png',
      createdByUserId: 'u1',
    });
    expect(await readFile(join(dir, 'public', `${file.id}.png`))).toEqual(PNG);
    // Nothing half-written is left behind.
    expect(await readdir(dir)).toEqual(expect.arrayContaining(['public', 'private']));
    expect((await readdir(dir)).filter((n) => n.startsWith('.partial'))).toEqual([]);
  });

  it('gives each public file its /files URL', async () => {
    const { file } = await storePng();
    expect(await service.urls([file.id, null])).toEqual(
      new Map([[file.id, `/files/${file.id}.png`]]),
    );
  });

  it('removes the file again when linking it fails', async () => {
    await expect(
      storePng(
        vi.fn(async () => {
          throw new Error('rank gone');
        }),
      ),
    ).rejects.toThrow('rank gone');
    expect(await readdir(join(dir, 'public'))).toEqual([]);
    expect(repo.rows.size).toBe(0);
  });

  it('refuses a body that is not the file itself', async () => {
    await expect(
      service.store('belt-image', { contentType: 'application/json', body: {} }, null, vi.fn()),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses a type the purpose does not allow, or bytes of another type', async () => {
    await expect(
      service.store('belt-image', { contentType: 'image/gif', body: PNG }, null, vi.fn()),
    ).rejects.toMatchObject({ response: { error: { code: 'FILE_INVALID' } } });
    await expect(
      service.store('belt-image', { contentType: 'image/jpeg', body: PNG }, null, vi.fn()),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses a file over the purpose limit', async () => {
    const big = Buffer.concat([PNG, Buffer.alloc(FILE_PURPOSE_RULES['belt-image'].maxBytes)]);
    await expect(
      service.store('belt-image', { contentType: 'image/png', body: big }, null, vi.fn()),
    ).rejects.toBeInstanceOf(PayloadTooLargeException);
  });

  it('removes a file: row and bytes; a missing one is fine', async () => {
    const { file } = await storePng();
    await service.remove(file.id);
    expect(await readdir(join(dir, 'public'))).toEqual([]);
    expect(repo.rows.size).toBe(0);
    await expect(service.remove(file.id)).resolves.toBeUndefined();
    await expect(service.remove(null)).resolves.toBeUndefined();
  });

  it('opens a file for reading when its purpose allows', async () => {
    const { file } = await storePng();
    const opened = await service.open(file.id, ability);
    expect(opened.size).toBe(PNG.length);
    opened.stream.destroy();
  });

  it('refuses to open a file the purpose does not let the user read', async () => {
    const { file } = await storePng();
    const spy = vi.spyOn(FILE_PURPOSE_RULES['belt-image'], 'canRead').mockReturnValue(false);
    await expect(service.open(file.id, ability)).rejects.toBeInstanceOf(ForbiddenException);
    spy.mockRestore();
  });

  it('answers 404 for an unknown file, or a row whose bytes are missing', async () => {
    await expect(service.open('nope', ability)).rejects.toBeInstanceOf(NotFoundException);
    const { file } = await storePng();
    await rm(join(dir, 'public', `${file.id}.png`));
    await expect(service.open(file.id, ability)).rejects.toBeInstanceOf(NotFoundException);
  });
});
