import { describe, expect, it } from 'vitest';

import { SetTourStatusSchema, TourIdSchema, UserTourSchema } from '../guided-tours.js';

describe('guided tours contract', () => {
  it('round-trips its examples', () => {
    const tour = UserTourSchema.meta()?.example;
    expect(UserTourSchema.parse(tour)).toEqual(tour);
    const input = SetTourStatusSchema.meta()?.example;
    expect(SetTourStatusSchema.parse(input)).toEqual(input);
  });

  it('accepts only known tours, statuses and positive versions', () => {
    expect(TourIdSchema.safeParse('a-tour-that-does-not-exist').success).toBe(false);
    for (const id of ['getting-started', 'teaching', 'club', 'federation', 'system']) {
      expect(TourIdSchema.safeParse(id).success, id).toBe(true);
    }
    expect(SetTourStatusSchema.safeParse({ version: 0, status: 'completed' }).success).toBe(false);
    expect(SetTourStatusSchema.safeParse({ version: 1, status: 'started' }).success).toBe(false);
  });
});
