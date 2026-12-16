import { describe, expect, it } from 'vitest';

import { AttentionItemSchema, AttentionSummarySchema } from '../dashboard.js';

describe('dashboard contract', () => {
  it('round-trips the examples', () => {
    for (const schema of [AttentionSummarySchema, AttentionItemSchema]) {
      const example = schema.meta()?.example;
      expect(schema.parse(example)).toEqual(example);
    }
  });

  it('refuses an item with nothing to do', () => {
    expect(
      AttentionItemSchema.safeParse({ kind: 'joinRequests', count: 0, href: '/x', date: null })
        .success,
    ).toBe(false);
  });
});
