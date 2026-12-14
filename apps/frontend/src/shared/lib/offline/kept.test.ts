import { afterEach, describe, expect, it } from 'vitest';

import { addDays, forgetKept, isKept, keep, keptSet, keptSets } from './kept.js';

afterEach(() => {
  forgetKept();
});

describe('kept sets', () => {
  const set = {
    id: 'grading-e1',
    until: '2027-03-17',
    preparedAt: null,
    queryKeys: [['grading-protocols', 'n1']],
  };

  it('keeps the queries of a set until its last day', () => {
    keep(set);
    expect(isKept(['grading-protocols', 'n1'], new Date('2027-03-17T20:00:00'))).toBe(true);
    expect(isKept(['grading-protocols', 'n2'], new Date('2027-03-17T20:00:00'))).toBe(false);
    expect(isKept(['grading-protocols', 'n1'], new Date('2027-03-18T08:00:00'))).toBe(false);
  });

  it('replaces a set with the same id, and forgets them all at sign-out', () => {
    keep({ ...set, until: '2099-01-01' });
    keep({ ...set, until: '2099-01-01', preparedAt: '2099-01-01T08:00:00.000Z' });
    expect(keptSets()).toHaveLength(1);
    expect(keptSet('grading-e1')?.preparedAt).toBe('2099-01-01T08:00:00.000Z');
    forgetKept();
    expect(keptSets()).toEqual([]);
  });

  it('adds days to a local date', () => {
    expect(addDays('2027-03-14', 3)).toBe('2027-03-17');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });
});
