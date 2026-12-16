import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FilesService } from '../files/files.service.js';

import { ShogoTitlesRepository } from './shogo-titles.repository.js';
import { ShogoTitlesService } from './shogo-titles.service.js';

const sysadmin = {
  id: 'u-sys',
  email: 'sys@example.com',
  emailVerified: true,
  name: 'Sys',
  image: null,
  role: 'sysadmin' as const,
  locale: 'en',
  deactivatedAt: null,
  memberships: [],
};

const UUID = '11111111-1111-1111-1111-111111111111';

const ROW = {
  code: 'renshi',
  nameEn: 'Renshi',
  nameSv: 'Renshi',
  nameFi: 'Renshi',
  nameJa: '錬士',
  minRankId: UUID,
  sortOrder: 1,
  visuals: { gradient: 'black' as const, overlayTopHalf: 'magenta' as const },
  imageFileId: null as string | null,
};

function repoStub() {
  return {
    findByCode: vi.fn(),
    findByKey: vi.fn(),
    findAll: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    countHistoryUsingShogo: vi.fn().mockResolvedValue(0),
    countProfilesUsingShogo: vi.fn().mockResolvedValue(0),
  } satisfies Record<keyof ShogoTitlesRepository, ReturnType<typeof vi.fn>>;
}

function filesStub() {
  return {
    store: vi.fn(),
    remove: vi.fn().mockResolvedValue(undefined),
    urls: vi.fn().mockResolvedValue(new Map()),
  };
}

async function makeService(
  repo: ReturnType<typeof repoStub>,
  files: ReturnType<typeof filesStub> = filesStub(),
) {
  const module = await Test.createTestingModule({
    providers: [
      ShogoTitlesService,
      { provide: ShogoTitlesRepository, useValue: repo },
      { provide: FilesService, useValue: files },
    ],
  }).compile();
  return module.get(ShogoTitlesService);
}

describe('ShogoTitlesService', () => {
  let repo: ReturnType<typeof repoStub>;
  let service: ShogoTitlesService;

  beforeEach(async () => {
    repo = repoStub();
    service = await makeService(repo);
  });

  it('list returns the API shape', async () => {
    repo.findAll.mockResolvedValue([ROW]);
    const out = await service.list();
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ code: 'renshi', sortOrder: 1 });
  });

  it('findByCode 404s when missing', async () => {
    repo.findByCode.mockResolvedValue(null);
    await expect(service.findByCode('nope')).rejects.toThrow(NotFoundException);
  });

  it('create inserts and returns the API shape', async () => {
    repo.insert.mockResolvedValue(ROW);
    const out = await service.create(ROW, sysadmin);
    expect(out.code).toBe('renshi');
  });

  it('update 404s when missing', async () => {
    repo.update.mockResolvedValue(null);
    await expect(service.update('nope', { sortOrder: 9 }, sysadmin)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('delete refuses with SHOGO_IN_USE when rank_history references it', async () => {
    repo.findByCode.mockResolvedValue(ROW);
    repo.countHistoryUsingShogo.mockResolvedValue(2);
    await expect(service.delete('renshi')).rejects.toThrow(ConflictException);
  });

  it('delete refuses with SHOGO_IN_USE when user_profile references it', async () => {
    repo.findByCode.mockResolvedValue(ROW);
    repo.countProfilesUsingShogo.mockResolvedValue(1);
    await expect(service.delete('renshi')).rejects.toThrow(ConflictException);
  });

  it('delete succeeds when both guards are clear', async () => {
    repo.findByCode.mockResolvedValue(ROW);
    repo.delete.mockResolvedValue(true);
    await service.delete('renshi');
    expect(repo.delete).toHaveBeenCalledWith('renshi');
  });

  it('delete 404s when missing', async () => {
    repo.findByCode.mockResolvedValue(null);
    await expect(service.delete('nope')).rejects.toThrow(NotFoundException);
  });
});

describe('ShogoTitlesService — picture', () => {
  const FILE_ID = '33333333-3333-3333-3333-333333333333';
  const OLD_FILE_ID = '44444444-4444-4444-4444-444444444444';
  let repo: ReturnType<typeof repoStub>;
  let files: ReturnType<typeof filesStub>;
  let service: ShogoTitlesService;

  beforeEach(async () => {
    repo = repoStub();
    files = filesStub();
    service = await makeService(repo, files);
  });

  it('shows the picture as the URL of its file', async () => {
    repo.findAll.mockResolvedValue([{ ...ROW, imageFileId: FILE_ID }, ROW]);
    files.urls.mockResolvedValue(new Map([[FILE_ID, `/files/${FILE_ID}.png`]]));
    const [withPicture, without] = await service.list();
    expect(withPicture!.imageUrl).toBe(`/files/${FILE_ID}.png`);
    expect(without!.imageUrl).toBeNull();
    // A file never changes, so its URL is looked up once.
    await service.list();
    expect(files.urls).toHaveBeenCalledTimes(1);
  });

  it('stores an upload as a belt-image, links it and removes the old picture', async () => {
    repo.findByCode.mockResolvedValue({ ...ROW, imageFileId: OLD_FILE_ID });
    repo.update.mockResolvedValue({ ...ROW, imageFileId: FILE_ID });
    files.store.mockImplementation(async (_purpose, _upload, _user, link) => ({
      file: { id: FILE_ID },
      linked: await link({ id: FILE_ID }),
    }));
    files.urls.mockResolvedValue(new Map([[FILE_ID, `/files/${FILE_ID}.png`]]));
    const upload = { contentType: 'image/png', body: Buffer.from('x') };

    const out = await service.setImage('renshi', upload, sysadmin);

    expect(files.store).toHaveBeenCalledWith('belt-image', upload, 'u-sys', expect.any(Function));
    expect(repo.update).toHaveBeenCalledWith('renshi', { imageFileId: FILE_ID });
    expect(files.remove).toHaveBeenCalledWith(OLD_FILE_ID);
    expect(out.imageUrl).toBe(`/files/${FILE_ID}.png`);
  });

  it('refuses a picture for a title that does not exist, storing nothing', async () => {
    repo.findByCode.mockResolvedValue(null);
    await expect(
      service.setImage('nope', { contentType: 'image/png', body: Buffer.from('x') }, sysadmin),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(files.store).not.toHaveBeenCalled();
  });

  it('removes the picture: unlinks it, then deletes the file', async () => {
    repo.findByCode.mockResolvedValue({ ...ROW, imageFileId: OLD_FILE_ID });
    repo.update.mockResolvedValue(ROW);
    const out = await service.removeImage('renshi');
    expect(repo.update).toHaveBeenCalledWith('renshi', { imageFileId: null });
    expect(files.remove).toHaveBeenCalledWith(OLD_FILE_ID);
    expect(out.imageUrl).toBeNull();
  });

  it('deletes the picture with the title', async () => {
    repo.findByCode.mockResolvedValue({ ...ROW, imageFileId: OLD_FILE_ID });
    repo.findByKey.mockResolvedValue({ ...ROW, imageFileId: OLD_FILE_ID });
    await service.delete('renshi');
    expect(repo.delete).toHaveBeenCalledWith('renshi');
    expect(files.remove).toHaveBeenCalledWith(OLD_FILE_ID);
  });
});
