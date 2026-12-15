export { BELT_IMAGE_MAX_BYTES, BELT_IMAGE_TYPES } from '@repo/contracts/ranks';
export type {
  BeltRank,
  CreateBeltRankInput,
  PublicRankResponse,
  UpdateBeltRankInput,
} from '@repo/contracts/ranks';

export {
  createBeltRank,
  deleteBeltRank,
  getBeltRank,
  getBeltRanks,
  getPublicRank,
  removeBeltRankImage,
  setBeltRankImage,
  updateBeltRank,
} from './api/belt-rank.api.js';

export {
  beltRankKeys,
  beltRankQueryOptions,
  listBeltRanksQueryOptions,
  publicRankQueryOptions,
  useCreateBeltRank,
  useDeleteBeltRank,
  useSetBeltRankImage,
  useUpdateBeltRank,
} from './lib/hooks.js';

export { ranksForOrganisation } from './lib/ladder.js';
