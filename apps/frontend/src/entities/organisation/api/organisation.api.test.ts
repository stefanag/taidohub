import { describe, expect, it, vi } from 'vitest';

vi.mock('@/shared/api', async (orig) => {
  const actual = await orig<typeof import('@/shared/api')>();
  return { ...actual, httpClient: vi.fn() };
});

import { listClubsBelow, setOrganisationSbkId } from './organisation.api.js';

import type { Organisation } from '@repo/contracts/organisations';

import { httpClient } from '@/shared/api';

const CLUB: Organisation = {
  id: '22222222-2222-4222-8222-222222222222',
  parentId: '11111111-1111-4111-8111-111111111111',
  type: 'club',
  shortCode: 'STK',
  slug: null,
  country: 'SWE',
  nameEn: 'Stockholm Taido',
  nameSv: 'Stockholms Taidoklubb',
  nameFi: 'Tukholman Taido',
  nameJa: null,
  logoUrl: null,
  address: null,
  contactEmail: null,
  headInstructorId: null,
  gradingAgeBasis: null,
  gradingThresholds: null,
  sbkId: '1400',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

describe('setOrganisationSbkId', () => {
  it('puts the number and checks the club that comes back', async () => {
    vi.mocked(httpClient).mockResolvedValue(CLUB);
    await expect(setOrganisationSbkId(CLUB.id, '1400')).resolves.toEqual(CLUB);
    expect(httpClient).toHaveBeenCalledWith(`/api/admin/organisations/${CLUB.id}/sbk-id`, {
      method: 'PUT',
      body: { sbkId: '1400' },
    });
  });

  it('sends null to remove the number', async () => {
    vi.mocked(httpClient).mockResolvedValue({ ...CLUB, sbkId: null });
    await setOrganisationSbkId(CLUB.id, null);
    expect(httpClient).toHaveBeenLastCalledWith(`/api/admin/organisations/${CLUB.id}/sbk-id`, {
      method: 'PUT',
      body: { sbkId: null },
    });
  });
});

describe('listClubsBelow', () => {
  it('reads and checks the clubs below a federation', async () => {
    vi.mocked(httpClient).mockResolvedValue({ data: [CLUB] });
    await expect(listClubsBelow(CLUB.parentId!)).resolves.toEqual({ data: [CLUB] });
    expect(httpClient).toHaveBeenLastCalledWith(`/api/admin/organisations/${CLUB.parentId}/clubs`);
  });

  it('refuses a club without the number field', async () => {
    const { sbkId: _drop, ...withoutNumber } = CLUB;
    vi.mocked(httpClient).mockResolvedValue({ data: [withoutNumber] });
    await expect(listClubsBelow(CLUB.parentId!)).rejects.toThrow();
  });
});
