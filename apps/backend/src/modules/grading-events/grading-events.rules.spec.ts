import { describe, expect, it } from 'vitest';

import {
  enrolmentOpen,
  isManagerRole,
  ladderFor,
  suggestNextRank,
  todayIso,
} from './grading-events.rules.js';

const KYU = 'kyu';
const DAN = 'dan';
const ranks = [
  { id: 'g3', organisationId: null, systemId: KYU, level: 1, nextRankId: null },
  { id: 'g2', organisationId: null, systemId: KYU, level: 2, nextRankId: null },
  { id: 'g1', organisationId: null, systemId: KYU, level: 3, nextRankId: 'gd1' },
  { id: 'gd1', organisationId: null, systemId: DAN, level: 1, nextRankId: null },
  { id: 's3', organisationId: 'se', systemId: KYU, level: 1, nextRankId: null },
  { id: 's2', organisationId: 'se', systemId: KYU, level: 2, nextRankId: null },
];

describe('grading-event rules', () => {
  it('treats orgadmins and instructors as organisers', () => {
    expect(isManagerRole('orgadmin')).toBe(true);
    expect(isManagerRole('instructor')).toBe(true);
    expect(isManagerRole('student')).toBe(false);
  });

  it('gives today in UTC', () => {
    expect(todayIso(new Date('2027-03-14T23:30:00Z'))).toBe('2027-03-14');
  });

  it('keeps enrolment open for a published event until it closes', () => {
    const event = { status: 'published', date: '2027-03-14', enrolmentClosesOn: '2027-03-01' };
    expect(enrolmentOpen(event, '2027-03-01')).toBe(true);
    expect(enrolmentOpen(event, '2027-03-02')).toBe(false);
    expect(enrolmentOpen({ ...event, enrolmentClosesOn: null }, '2027-03-14')).toBe(true);
    expect(enrolmentOpen({ ...event, enrolmentClosesOn: null }, '2027-03-15')).toBe(false);
    expect(enrolmentOpen({ ...event, status: 'draft' }, '2027-02-01')).toBe(false);
    expect(enrolmentOpen({ ...event, status: 'cancelled' }, '2027-02-01')).toBe(false);
  });

  it('uses the nearest ladder up the organisation tree, else the global one', () => {
    // A club under the Swedish federation, which has its own ladder.
    expect(ladderFor(ranks, ['club', 'se', 'int']).map((r) => r.id)).toEqual(['s3', 's2']);
    // A club under a federation without one.
    expect(ladderFor(ranks, ['club2', 'fi', 'int']).map((r) => r.id)).toEqual([
      'g3',
      'g2',
      'g1',
      'gd1',
    ]);
  });

  it('suggests the next rank when the event offers it', () => {
    const offered = [{ id: 'g2' }, { id: 'gd1' }];
    expect(suggestNextRank(ranks, 'g3', offered)).toBe('g2');
    // The explicit next rank across systems.
    expect(suggestNextRank(ranks, 'g1', offered)).toBe('gd1');
    // Next rank not offered, no history, unknown rank.
    expect(suggestNextRank(ranks, 'g2', offered)).toBeNull();
    expect(suggestNextRank(ranks, null, offered)).toBeNull();
    expect(suggestNextRank(ranks, 'nope', offered)).toBeNull();
  });
});
