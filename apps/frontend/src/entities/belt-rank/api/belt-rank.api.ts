import {
  BeltRankSchema,
  PublicRankResponseSchema,
  type BeltRank,
  type CreateBeltRankInput,
  type PublicRankResponse,
  type UpdateBeltRankInput,
} from '@repo/contracts/ranks';
import { BeltRanksRoutes, PublicRoutes } from '@repo/contracts/routes';

import { apiUrl, httpClient } from '@/shared/api';

/** Network surface for the BeltRank entity. */

/** A rank with its picture address made absolute, ready for an `<img src>`. */
function withPictureUrl(rank: BeltRank): BeltRank {
  return rank.imageUrl ? { ...rank, imageUrl: apiUrl(rank.imageUrl) } : rank;
}

export async function getBeltRanks(): Promise<BeltRank[]> {
  const raw = await httpClient(BeltRanksRoutes.base);
  return BeltRankSchema.array().parse(raw).map(withPictureUrl);
}

export async function getBeltRank(id: string): Promise<BeltRank> {
  const raw = await httpClient(BeltRanksRoutes.byId(id));
  return withPictureUrl(BeltRankSchema.parse(raw));
}

export async function createBeltRank(input: CreateBeltRankInput): Promise<BeltRank> {
  const raw = await httpClient(BeltRanksRoutes.base, { method: 'POST', body: input });
  return BeltRankSchema.parse(raw);
}

export async function updateBeltRank(
  id: string,
  input: UpdateBeltRankInput,
): Promise<BeltRank> {
  const raw = await httpClient(BeltRanksRoutes.byId(id), { method: 'PATCH', body: input });
  return BeltRankSchema.parse(raw);
}

export async function deleteBeltRank(id: string): Promise<void> {
  await httpClient(BeltRanksRoutes.byId(id), { method: 'DELETE' });
}

export async function getPublicRank(slug: string): Promise<PublicRankResponse> {
  const raw = await httpClient(PublicRoutes.rankBySlug(slug));
  const response = PublicRankResponseSchema.parse(raw);
  return { ...response, rank: withPictureUrl(response.rank) };
}

/** Sets or replaces a rank's picture: the file itself, as its own type. */
export async function setBeltRankImage(id: string, file: File): Promise<BeltRank> {
  const raw = await httpClient(BeltRanksRoutes.image(id), {
    method: 'PUT',
    rawBody: file,
    headers: { 'Content-Type': file.type, Accept: 'application/json' },
  });
  return withPictureUrl(BeltRankSchema.parse(raw));
}

/** Removes a rank's picture. */
export async function removeBeltRankImage(id: string): Promise<BeltRank> {
  const raw = await httpClient(BeltRanksRoutes.image(id), { method: 'DELETE' });
  return withPictureUrl(BeltRankSchema.parse(raw));
}
