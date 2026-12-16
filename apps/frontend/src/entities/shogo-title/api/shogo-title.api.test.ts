import { describe, expect, it, vi } from 'vitest';

vi.mock('@/shared/api', async (orig) => {
  const actual = await orig<typeof import('@/shared/api')>();
  return { ...actual, httpClient: vi.fn(), uploadFile: vi.fn() };
});

import {
  createShogoTitle,
  deleteShogoTitle,
  getShogoTitles,
  removeShogoTitleImage,
  setShogoTitleImage,
  updateShogoTitle,
} from './shogo-title.api.js';

import { httpClient, uploadFile } from '@/shared/api';

const ROW = {
  code: 'renshi',
  nameEn: 'Renshi',
  nameSv: 'Renshi',
  nameFi: 'Renshi',
  nameJa: '錬士',
  minRankId: '7d3a2e0e-2e8c-4b7a-9a6e-1f9d1e54b8f4',
  sortOrder: 1,
  visuals: { gradient: 'black', overlayTopHalf: 'magenta' },
  imageUrl: null,
};

const mockedHttp = vi.mocked(httpClient);

describe('shogo-title api', () => {
  it('getShogoTitles GETs /api/shogo-titles', async () => {
    mockedHttp.mockResolvedValueOnce([ROW]);
    const out = await getShogoTitles();
    expect(mockedHttp).toHaveBeenCalledWith('/api/shogo-titles');
    expect(out[0]?.nameEn).toBe('Renshi');
  });

  it('createShogoTitle POSTs /api/shogo-titles', async () => {
    mockedHttp.mockResolvedValueOnce(ROW);
    const input = {
      code: 'renshi',
      nameEn: 'Renshi',
      nameSv: 'Renshi',
      nameFi: 'Renshi',
      nameJa: '錬士',
      minRankId: '7d3a2e0e-2e8c-4b7a-9a6e-1f9d1e54b8f4',
      sortOrder: 1,
      visuals: { gradient: 'black' as const, overlayTopHalf: 'magenta' as const },
    };
    await createShogoTitle(input);
    expect(mockedHttp).toHaveBeenCalledWith('/api/shogo-titles', {
      method: 'POST',
      body: input,
    });
  });

  it('updateShogoTitle PATCHes /api/shogo-titles/:code', async () => {
    mockedHttp.mockResolvedValueOnce(ROW);
    await updateShogoTitle('renshi', { sortOrder: 99 });
    expect(mockedHttp).toHaveBeenCalledWith('/api/shogo-titles/renshi', {
      method: 'PATCH',
      body: { sortOrder: 99 },
    });
  });

  it('deleteShogoTitle DELETEs /api/shogo-titles/:code', async () => {
    mockedHttp.mockResolvedValueOnce(undefined);
    await deleteShogoTitle('renshi');
    expect(mockedHttp).toHaveBeenCalledWith('/api/shogo-titles/renshi', {
      method: 'DELETE',
    });
  });

  it('getShogoTitles makes a picture address absolute', async () => {
    mockedHttp.mockResolvedValueOnce([{ ...ROW, imageUrl: '/files/abc.png' }]);
    const [title] = await getShogoTitles();
    expect(title?.imageUrl).toBe('http://localhost:3001/files/abc.png');
  });

  it('setShogoTitleImage uploads the file to the title picture endpoint', async () => {
    const mockedUpload = vi.mocked(uploadFile);
    mockedUpload.mockResolvedValueOnce({ ...ROW, imageUrl: '/files/abc.png' });
    const file = new File(['png'], 'renshi.png', { type: 'image/png' });
    const out = await setShogoTitleImage('renshi', file);
    expect(mockedUpload).toHaveBeenCalledWith('/api/shogo-titles/renshi/image', file);
    expect(out.imageUrl).toBe('http://localhost:3001/files/abc.png');
  });

  it('removeShogoTitleImage DELETEs the picture', async () => {
    mockedHttp.mockResolvedValueOnce(ROW);
    await removeShogoTitleImage('renshi');
    expect(mockedHttp).toHaveBeenCalledWith('/api/shogo-titles/renshi/image', {
      method: 'DELETE',
    });
  });
});
