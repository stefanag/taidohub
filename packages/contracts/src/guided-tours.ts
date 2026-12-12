import { z } from 'zod';

/**
 * The signed-in user's progress through the guided tours, so a tour is not
 * offered again on every device. See
 * docs/superpowers/plans/2026-12-11-help-and-guided-tour.md (stage 2).
 */

/**
 * Tours the app offers: getting started for everyone, then one per role
 * (instructor and examiner, club, federation, system).
 */
export const TOUR_IDS = ['getting-started', 'teaching', 'club', 'federation', 'system'] as const;
export const TourIdSchema = z
  .enum(TOUR_IDS)
  .meta({ id: 'TourId', description: 'A guided tour of the web app.' });
export type TourId = z.infer<typeof TourIdSchema>;

export const TourStatusSchema = z.enum(['completed', 'dismissed']).meta({
  id: 'TourStatus',
  description: 'Completed: walked to the last step. Dismissed: declined or closed early.',
});
export type TourStatus = z.infer<typeof TourStatusSchema>;

export const UserTourSchema = z
  .object({
    tourId: TourIdSchema,
    /** The tour's version when the user finished or declined it. */
    version: z.number().int().min(1),
    status: TourStatusSchema,
    updatedAt: z.iso.datetime(),
  })
  .meta({
    id: 'UserTour',
    description:
      "The signed-in user's outcome for one tour. A tour whose version is newer than the stored one is offered again.",
    example: {
      tourId: 'getting-started',
      version: 1,
      status: 'completed',
      updatedAt: '2026-12-11T18:30:00.000Z',
    },
  });
export type UserTour = z.infer<typeof UserTourSchema>;

export const SetTourStatusSchema = z
  .object({ version: z.number().int().min(1), status: TourStatusSchema })
  .meta({
    id: 'SetTourStatusInput',
    description: 'Records that the signed-in user completed or dismissed a version of a tour.',
    example: { version: 1, status: 'dismissed' },
  });
export type SetTourStatusInput = z.infer<typeof SetTourStatusSchema>;

export const UserToursResponseSchema = z
  .array(UserTourSchema)
  .meta({ id: 'UserTours', description: "The signed-in user's tour outcomes." });
