import { describe, expect, it } from 'vitest';

import {
  appointmentCovers,
  enrolmentOpen,
  gradeLabel,
  heldOrBelow,
  isManagerRole,
  ladderFor,
  rankWithinCap,
  reportDenial,
  resolveDenial,
  suggestNextRank,
  todayIso,
  twoStepRankId,
} from './grading-events.rules.js';

const KYU = 'kyu';
const DAN = 'dan';
const ranks = [
  // As in the kyu system, a lower level is the higher rank: 3rd → 2nd → 1st kyu → 1st dan.
  { id: 'g3', organisationId: null, systemId: KYU, level: 3, nextRankId: 'g2' },
  { id: 'g2', organisationId: null, systemId: KYU, level: 2, nextRankId: 'g1' },
  { id: 'g1', organisationId: null, systemId: KYU, level: 1, nextRankId: 'gd1' },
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
    // The next rank across systems.
    expect(suggestNextRank(ranks, 'g1', offered)).toBe('gd1');
    // Next rank not offered, no next rank, no history, unknown rank.
    expect(suggestNextRank(ranks, 'g2', offered)).toBeNull();
    expect(suggestNextRank(ranks, 's3', offered)).toBeNull();
    expect(suggestNextRank(ranks, null, offered)).toBeNull();
    expect(suggestNextRank(ranks, 'nope', offered)).toBeNull();
  });

  it('caps an examiner along the next-rank chain, not by level', () => {
    // A cap of 1st kyu covers 3rd and 2nd kyu (higher levels) but not 1st dan.
    expect(rankWithinCap(ranks, 'g3', 'g1')).toBe(true);
    expect(rankWithinCap(ranks, 'g1', 'g1')).toBe(true);
    expect(rankWithinCap(ranks, 'gd1', 'g1')).toBe(false);
    // A dan cap covers the kyu ranks leading up to it.
    expect(rankWithinCap(ranks, 'g3', 'gd1')).toBe(true);
    // Another ladder, and a cycle in a misconfigured chain, are not covered.
    expect(rankWithinCap(ranks, 's2', 'gd1')).toBe(false);
    const cyclic = [
      { id: 'a', systemId: KYU, level: 1, nextRankId: 'b' },
      { id: 'b', systemId: KYU, level: 2, nextRankId: 'a' },
    ];
    expect(rankWithinCap(cyclic, 'a', 'c')).toBe(false);
  });

  it('lets an appointment cover events of its federation and below, or all if international', () => {
    const chain = ['club', 'se', 'world'];
    expect(appointmentCovers({ id: 'se', type: 'national_federation' }, chain)).toBe(true);
    expect(appointmentCovers({ id: 'fi', type: 'national_federation' }, chain)).toBe(false);
    expect(appointmentCovers({ id: 'other', type: 'international_federation' }, chain)).toBe(true);
  });
});

describe('reportDenial', () => {
  const base = {
    today: '2027-03-14',
    event: { status: 'published', date: '2027-03-14' },
    enrolment: { userId: 'taidoka', rankId: 'g2', result: null, resultByUserId: null },
    actor: { id: 'examiner', isSysadmin: false },
    isEventExaminer: true,
    capRankIds: ['g1'],
    ranks,
  };

  it('lets an examiner of the event, capped high enough, report from the grading date on', () => {
    expect(reportDenial(base)).toBeNull();
    expect(reportDenial({ ...base, today: '2027-03-13' })).toBe('RESULT_BEFORE_GRADING_DATE');
    expect(reportDenial({ ...base, event: { ...base.event, status: 'cancelled' } })).toBe(
      'GRADING_EVENT_CANCELLED',
    );
  });

  it('refuses non-examiners, one’s own result and a rank above the cap', () => {
    expect(reportDenial({ ...base, isEventExaminer: false })).toBe('NOT_EVENT_EXAMINER');
    expect(reportDenial({ ...base, enrolment: { ...base.enrolment, userId: 'examiner' } })).toBe(
      'CANNOT_GRADE_SELF',
    );
    expect(reportDenial({ ...base, enrolment: { ...base.enrolment, rankId: 'gd1' } })).toBe(
      'EXAMINER_CAP_TOO_LOW',
    );
    expect(reportDenial({ ...base, capRankIds: [] })).toBe('EXAMINER_CAP_TOO_LOW');
  });

  it('lets only the reporting examiner or a sysadmin correct a result', () => {
    const reported = { ...base.enrolment, result: 'pass', resultByUserId: 'other' };
    expect(reportDenial({ ...base, enrolment: reported })).toBe('RESULT_ALREADY_REPORTED');
    expect(
      reportDenial({ ...base, enrolment: { ...reported, resultByUserId: 'examiner' } }),
    ).toBeNull();
    expect(
      reportDenial({
        ...base,
        enrolment: reported,
        actor: { id: 'admin', isSysadmin: true },
        isEventExaminer: false,
      }),
    ).toBeNull();
  });
});

describe('resolveDenial', () => {
  const base = {
    condition: { status: 'active', responsibleExaminerId: 'resp' },
    enrolment: { userId: 'taidoka', rankId: 'g2' },
    actor: { id: 'resp', isSysadmin: false },
    isEventExaminer: false,
    capRankIds: [] as string[],
    ranks,
  };

  it('lets the responsible examiner resolve an active condition, even after leaving the grading', () => {
    expect(resolveDenial(base)).toBeNull();
    expect(resolveDenial({ ...base, condition: { ...base.condition, status: 'fulfilled' } })).toBe(
      'CONDITION_RESOLVED',
    );
  });

  it('lets another examiner of the grading resolve it when their cap reaches the rank (D7)', () => {
    const other = { ...base, actor: { id: 'other', isSysadmin: false } };
    expect(resolveDenial(other)).toBe('NOT_EVENT_EXAMINER');
    expect(resolveDenial({ ...other, isEventExaminer: true, capRankIds: ['g3'] })).toBe(
      'EXAMINER_CAP_TOO_LOW',
    );
    expect(resolveDenial({ ...other, isEventExaminer: true, capRankIds: ['g1'] })).toBeNull();
    expect(resolveDenial({ ...other, actor: { id: 'admin', isSysadmin: true } })).toBeNull();
  });

  it('never lets the taidoka resolve their own condition', () => {
    expect(resolveDenial({ ...base, enrolment: { ...base.enrolment, userId: 'resp' } })).toBe(
      'CANNOT_GRADE_SELF',
    );
  });
});

describe('gradeLabel', () => {
  it('writes grades as the federation reports do', () => {
    expect(gradeLabel({ level: 5, rankName: 'Gokyu', beltSystemName: 'Kyu' })).toBe('5 Kyu');
    expect(gradeLabel({ level: 1, rankName: 'Shodan', beltSystemName: 'Dan' })).toBe('1 Dan');
    expect(gradeLabel({ level: 0, rankName: 'Mukyu', beltSystemName: 'Kyu' })).toBe('Mukyu');
  });
});

describe('heldOrBelow', () => {
  it('blocks a held rank and every rank below it on the chain', () => {
    const held = new Set(['g2']);
    expect(heldOrBelow(ranks, 'g2', held)).toBe(true);
    expect(heldOrBelow(ranks, 'g3', held)).toBe(true);
    expect(heldOrBelow(ranks, 'g1', held)).toBe(false);
    expect(heldOrBelow(ranks, 'gd1', held)).toBe(false);
    expect(heldOrBelow(ranks, 'g3', new Set())).toBe(false);
  });
});

describe('twoStepRankId', () => {
  const k = (
    id: string,
    level: number,
    nextRankId: string | null,
    twoStepAllowed: boolean | null = null,
  ) => ({
    id,
    level,
    nextRankId,
    system: 'kyu' as const,
    twoStepAllowed,
  });
  const ladder = [
    { id: 'm1', level: 1, nextRankId: 'm2', system: 'mon' as const, twoStepAllowed: null },
    { id: 'm2', level: 2, nextRankId: 'k0', system: 'mon' as const, twoStepAllowed: false },
    k('k0', 0, 'k6'),
    k('k6', 6, 'k5'),
    k('k5', 5, 'k4', false),
    k('k4', 4, 'k3'),
    k('k3', 3, 'k2'),
    k('k2', 2, 'k1'),
    k('k1', 1, 'd1'),
    { id: 'd1', level: 1, nextRankId: 'd2', system: 'other' as const, twoStepAllowed: null },
    { id: 'd2', level: 2, nextRankId: null, system: 'other' as const, twoStepAllowed: null },
  ];

  it('lets a taidoka holding up to 3 kyu pass two steps, whatever the colours', () => {
    expect(twoStepRankId(ladder, 'k2', 'k3')).toBe('k1');
    expect(twoStepRankId(ladder, 'k3', 'k4')).toBe('k2');
    expect(twoStepRankId(ladder, 'k6', 'k0')).toBe('k5');
    expect(twoStepRankId(ladder, 'k6', null)).toBe('k5');
    expect(twoStepRankId(ladder, 'm2', 'm1')).toBe('k0');
  });

  it('never from 2 kyu or higher, into a dan grade, or where the held rank says no', () => {
    expect(twoStepRankId(ladder, 'k1', 'k2')).toBeNull();
    expect(twoStepRankId(ladder, 'k1', 'k3')).toBeNull();
    expect(twoStepRankId(ladder, 'd1', 'k1')).toBeNull();
    expect(twoStepRankId(ladder, 'k4', 'k5')).toBeNull();
    expect(twoStepRankId(ladder, 'k0', 'm2')).toBeNull();
    expect(twoStepRankId(ladder, 'd2', 'd1')).toBeNull();
    expect(twoStepRankId(ladder, 'nope', null)).toBeNull();
  });
});
