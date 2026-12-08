import { describe, expect, it } from 'vitest';

import { daysUntil, localToday } from './deadline.js';

describe('daysUntil', () => {
  it('counts whole days, negative once passed', () => {
    expect(daysUntil('2027-03-14', '2027-03-14')).toBe(0);
    expect(daysUntil('2027-04-01', '2027-03-14')).toBe(18);
    expect(daysUntil('2027-03-10', '2027-03-14')).toBe(-4);
    // Across the switch to summer time.
    expect(daysUntil('2027-03-29', '2027-03-27')).toBe(2);
  });

  it('gives the local date', () => {
    expect(localToday(new Date(2027, 0, 5, 23, 30))).toBe('2027-01-05');
  });
});
