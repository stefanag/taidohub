import { describe, expect, it } from 'vitest';

import {
  AppointGradingExaminerSchema,
  CreateGradingEnrolmentSchema,
  GradingConditionSchema,
  GradingEnrolmentSchema,
  GradingEventSchema,
  GradingReportQuerySchema,
  GradingReportRowSchema,
  ReportGradingResultSchema,
  SaveGradingEventSchema,
  SetGradingEventExaminersSchema,
  GradingGuestApplicationInputSchema,
  GradingGuestApplicationViewSchema,
} from '../grading-events.js';

describe('grading-events contracts', () => {
  it('round-trips the examples', () => {
    for (const schema of [
      GradingEventSchema,
      GradingEnrolmentSchema,
      GradingConditionSchema,
      GradingReportRowSchema,
      GradingGuestApplicationInputSchema,
      GradingGuestApplicationViewSchema,
    ]) {
      const example = schema.meta()?.example;
      expect(schema.parse(example)).toEqual(example);
    }
  });

  it('refuses a guest application without a valid email or name', () => {
    const example = GradingGuestApplicationInputSchema.meta()!.example as Record<string, unknown>;
    expect(
      GradingGuestApplicationInputSchema.safeParse({ ...example, email: 'nope' }).success,
    ).toBe(false);
    expect(
      GradingGuestApplicationInputSchema.safeParse({ ...example, firstName: ' ' }).success,
    ).toBe(false);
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

  it('accepts at most one head examiner and no duplicates', () => {
    const one = { userId: 'u-1', isHead: true };
    expect(SetGradingEventExaminersSchema.parse({ examiners: [{ userId: 'u-2' }, one] })).toEqual({
      examiners: [{ userId: 'u-2', isHead: false }, one],
    });
    expect(
      SetGradingEventExaminersSchema.safeParse({
        examiners: [one, { userId: 'u-2', isHead: true }],
      }).success,
    ).toBe(false);
    expect(SetGradingEventExaminersSchema.safeParse({ examiners: [one, one] }).success).toBe(false);
  });

  it('reports pass or fail, and appoints with a rank cap', () => {
    expect(ReportGradingResultSchema.safeParse({ result: 'pass' }).success).toBe(true);
    // Only a pass can be two steps.
    expect(ReportGradingResultSchema.safeParse({ result: 'pass', twoSteps: true }).success).toBe(
      true,
    );
    expect(ReportGradingResultSchema.safeParse({ result: 'fail', twoSteps: true }).success).toBe(
      false,
    );
    // A conditional pass needs its condition.
    expect(ReportGradingResultSchema.safeParse({ result: 'conditional_pass' }).success).toBe(false);
    expect(
      ReportGradingResultSchema.safeParse({
        result: 'conditional_pass',
        condition: { description: 'Redo kata 2', deadline: '2027-04-30' },
      }).success,
    ).toBe(true);
    expect(
      AppointGradingExaminerSchema.safeParse({
        organisationId: base.organisationId,
        userId: 'u-1',
        maxRankId: base.rankIds[0],
      }).success,
    ).toBe(true);
  });

  it('reads the report period and includes the clubs below by default', () => {
    const q = { organisationId: base.organisationId, from: '2027-01-01', to: '2027-12-31' };
    expect(GradingReportQuerySchema.parse(q).includeDescendants).toBe(true);
    expect(
      GradingReportQuerySchema.parse({ ...q, includeDescendants: 'false' }).includeDescendants,
    ).toBe(false);
    expect(GradingReportQuerySchema.safeParse({ ...q, to: '2026-12-31' }).success).toBe(false);
  });
});
