import { ShogoTitlesRoutes } from '@repo/contracts/routes';
import {
  ShogoTitleSchema,
  type ShogoTitle,
  type CreateShogoTitleInput,
  type UpdateShogoTitleInput,
} from '@repo/contracts/shogo-titles';

import { apiUrl, httpClient, uploadFile } from '@/shared/api';

/** Network surface for the ShogoTitle entity. */

/** A title with its picture address made absolute, ready for an `<img src>`. */
function withPictureUrl(title: ShogoTitle): ShogoTitle {
  return title.imageUrl ? { ...title, imageUrl: apiUrl(title.imageUrl) } : title;
}

export async function getShogoTitles(): Promise<ShogoTitle[]> {
  const raw = await httpClient(ShogoTitlesRoutes.base);
  return ShogoTitleSchema.array().parse(raw).map(withPictureUrl);
}

export async function createShogoTitle(input: CreateShogoTitleInput): Promise<ShogoTitle> {
  const raw = await httpClient(ShogoTitlesRoutes.base, { method: 'POST', body: input });
  return withPictureUrl(ShogoTitleSchema.parse(raw));
}

export async function updateShogoTitle(
  code: string,
  input: UpdateShogoTitleInput,
): Promise<ShogoTitle> {
  const raw = await httpClient(ShogoTitlesRoutes.byCode(code), {
    method: 'PATCH',
    body: input,
  });
  return withPictureUrl(ShogoTitleSchema.parse(raw));
}

export async function deleteShogoTitle(code: string): Promise<void> {
  await httpClient(ShogoTitlesRoutes.byCode(code), { method: 'DELETE' });
}

/** Uploads the title's belt picture, replacing any it had. Sysadmin only. */
export async function setShogoTitleImage(code: string, file: File): Promise<ShogoTitle> {
  const raw = await uploadFile(ShogoTitlesRoutes.image(code), file);
  return withPictureUrl(ShogoTitleSchema.parse(raw));
}

/** Removes the title's belt picture; the belt is drawn from its colours again. */
export async function removeShogoTitleImage(code: string): Promise<ShogoTitle> {
  const raw = await httpClient(ShogoTitlesRoutes.image(code), { method: 'DELETE' });
  return withPictureUrl(ShogoTitleSchema.parse(raw));
}
