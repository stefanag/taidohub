import { describe, expect, it } from 'vitest';

import {
  GradingProtocolSchema,
  MarkCheckpointSchema,
  ProtocolScoreSchema,
  UpdateGradingProtocolSchema,
} from '../grading-protocols.js';

describe('grading-protocols contracts', () => {
  it('round-trips the examples', () => {
    for (const schema of [GradingProtocolSchema, ProtocolScoreSchema]) {
      const example = (schema.meta() as { example: unknown }).example;
      expect(schema.parse(example)).toEqual(example);
    }
  });

  it('marks 1 point by default and at most 2', () => {
    expect(MarkCheckpointSchema.parse({})).toEqual({ points: 1 });
    expect(MarkCheckpointSchema.safeParse({ points: 3 }).success).toBe(false);
  });

  it('takes notes to set or remove and bounds the texts', () => {
    expect(
      UpdateGradingProtocolSchema.parse({ notes: { 'kiso.rei': ' Bow ', 'kiso.kamae': null } }),
    ).toEqual({ notes: { 'kiso.rei': 'Bow', 'kiso.kamae': null } });
    expect(UpdateGradingProtocolSchema.safeParse({ writtenScore: 101 }).success).toBe(false);
    expect(UpdateGradingProtocolSchema.safeParse({ goodPoints: 'x'.repeat(4001) }).success).toBe(
      false,
    );
  });
});
