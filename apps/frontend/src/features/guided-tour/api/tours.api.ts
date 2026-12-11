import {
  SetTourStatusSchema,
  UserTourSchema,
  UserToursResponseSchema,
  type SetTourStatusInput,
  type TourId,
  type UserTour,
} from '@repo/contracts/guided-tours';
import { GuidedTourRoutes } from '@repo/contracts/routes';

import { httpClient } from '@/shared/api';

/** The signed-in user's tour outcomes. */
export async function getMyTours(): Promise<UserTour[]> {
  return UserToursResponseSchema.parse(await httpClient(GuidedTourRoutes.list));
}

/** Records that the signed-in user completed or dismissed a version of a tour. */
export async function setTourStatus(tourId: TourId, input: SetTourStatusInput): Promise<UserTour> {
  return UserTourSchema.parse(
    await httpClient(GuidedTourRoutes.one(tourId), {
      method: 'PUT',
      body: SetTourStatusSchema.parse(input),
    }),
  );
}
