import { describe, expect, it } from 'vitest';

import {
  CreateGradingEnrolmentSchema,
  GradingEnrolmentSchema,
  GradingEventSchema,
  SaveGradingEventSchema,
} from '../grading-events.js';

describe('grading-events contracts', () => {
  it('round-trips the examples', () => {
    for (const schema of [GradingEventSchema, GradingEnrolmentSchema]) {
      const example = schema.meta()?.example;
      expect(schema.parse(example)).toEqual(example);
    }
  });

  const base = {
    organisationId: 'c5a1d6f0-9f3a-4b2c-8d4e-6f7a8b9c0d1e',
    date: '2027-03-14',
    rankIds: ['1f2e3d4c-5b6a-4789-8a9b-0c1d2e3f4a5b'],
  };

  it('defaults a new event to draft and accepts a time and a closing date', () => {
    const parsed = SaveGradingEventSchema.parse({
      ...base,
      startsAt: '09:30',
      enrolmentClosesOn: '2027-03-14',
    });
    expect(parsed.status).toBe('draft');
  });

  it('rejects enrolment closing after the grading, a bad time and no ranks', () => {
    expect(
      SaveGradingEventSchema.safeParse({ ...base, enrolmentClosesOn: '2027-03-15' }).success,
    ).toBe(false);
    expect(SaveGradingEventSchema.safeParse({ ...base, startsAt: '25:00' }).success).toBe(false);
    expect(SaveGradingEventSchema.safeParse({ ...base, rankIds: [] }).success).toBe(false);
  });

  it('enrols yourself when no user is given', () => {
    expect(CreateGradingEnrolmentSchema.parse({ rankId: base.rankIds[0] })).toEqual({
      rankId: base.rankIds[0],
    });
  });
});
