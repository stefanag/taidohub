export type {
  ShogoTitle,
  CreateShogoTitleInput,
  UpdateShogoTitleInput,
} from '@repo/contracts/shogo-titles';

export {
  createShogoTitle,
  deleteShogoTitle,
  getShogoTitles,
  removeShogoTitleImage,
  setShogoTitleImage,
  updateShogoTitle,
} from './api/shogo-title.api.js';

export {
  shogoTitleKeys,
  listShogoTitlesQueryOptions,
  shogoTitleQueryOptions,
  useCreateShogoTitle,
  useDeleteShogoTitle,
  useSetShogoTitleImage,
  useUpdateShogoTitle,
} from './lib/hooks.js';
