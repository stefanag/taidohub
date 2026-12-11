import { type SetTourStatusInput, type TourId, type UserTour } from '@repo/contracts/guided-tours';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getMyTours, setTourStatus } from '../api/tours.api.js';

const KEY = ['me', 'tours'] as const;

/** The signed-in user's tour outcomes; off while `enabled` is false. */
export function useMyToursQuery(enabled: boolean) {
  return useQuery({ queryKey: KEY, queryFn: getMyTours, enabled, staleTime: 5 * 60_000 });
}

export function useSetTourStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (args: { tourId: TourId } & SetTourStatusInput) =>
      setTourStatus(args.tourId, { version: args.version, status: args.status }),
    onSuccess: (saved: UserTour) => {
      client.setQueryData<UserTour[]>(KEY, (old = []) => [
        ...old.filter((t) => t.tourId !== saved.tourId),
        saved,
      ]);
    },
  });
}
