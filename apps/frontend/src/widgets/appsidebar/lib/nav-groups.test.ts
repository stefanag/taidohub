import { describe, expect, it } from 'vitest';

import { activeItem, buildNavGroups, type NavContext } from './nav-groups.js';

const base: NavContext = {
  isSysadmin: false,
  isInstructor: false,
  isExaminer: false,
  isClubAdmin: false,
  isFederationAdmin: false,
  flags: { trainingLog: true, selfTest: true, gradings: true },
};

/** `{ group: [paths] }`, in order. */
const layout = (ctx: Partial<NavContext>) =>
  Object.fromEntries(
    buildNavGroups({ ...base, ...ctx }).map((g) => [g.key, g.items.map((i) => i.to)]),
  );

const TRAINING = [
  '/dashboard',
  '/progression',
  '/grading-history',
  '/techniques',
  '/patterns',
  '/training',
  '/self-test',
  '/gradings',
];

describe('buildNavGroups', () => {
  it('gives a plain user only their own training, without the profile', () => {
    expect(layout({})).toEqual({ training: TRAINING });
  });

  it('leaves out pages whose feature is off', () => {
    const groups = layout({
      isExaminer: true,
      isClubAdmin: true,
      flags: { trainingLog: false, selfTest: false, gradings: false },
    });
    expect(groups.training).toEqual([
      '/dashboard',
      '/progression',
      '/grading-history',
      '/techniques',
      '/patterns',
    ]);
    expect(groups.teaching).toBeUndefined();
    expect(groups.club).not.toContain('/admin/grading-results');
  });

  it('gives instructors and examiners their own group', () => {
    expect(layout({ isInstructor: true, isExaminer: true }).teaching).toEqual([
      '/students',
      '/gradings/conditions',
      '/admin/requirement-sets',
      '/admin/rank-requirements',
    ]);
  });

  it('gives a club admin the club group, without examiners', () => {
    expect(layout({ isClubAdmin: true }).club).toEqual([
      '/my-organisation',
      '/admin/grading-results',
      '/admin/requirement-sets',
      '/admin/rank-requirements',
      '/admin/legal-documents',
      '/pending-operations',
      '/club/quotes',
    ]);
  });

  it('gives an instructor the club quotes', () => {
    expect(layout({ isInstructor: true }).club).toEqual(['/club/quotes']);
  });

  it('gives a federation admin the federation group, with examiners', () => {
    expect(layout({ isFederationAdmin: true })).toEqual({
      training: TRAINING,
      federation: [
        '/my-organisation',
        '/admin/grading-examiners',
        '/admin/grading-results',
        '/admin/requirement-sets',
        '/admin/rank-requirements',
        '/admin/legal-documents',
        '/pending-operations',
      ],
    });
  });

  it('shows a page once, in the most administrative of the roles that offer it', () => {
    const groups = layout({ isInstructor: true, isClubAdmin: true, isFederationAdmin: true });
    expect(groups.teaching).toEqual(['/students']);
    // Only the club's quotes stay in the club group.
    expect(groups.club).toEqual(['/club/quotes']);
    expect(groups.federation).toContain('/admin/requirement-sets');
    expect(groups.federation).toContain('/my-organisation');
  });

  it('gives a sysadmin the federation group and the system group', () => {
    const groups = layout({ isSysadmin: true });
    expect(Object.keys(groups)).toEqual(['training', 'federation', 'system']);
    // A sysadmin without a federation membership has no "My federation".
    expect(groups.federation).not.toContain('/my-organisation');
    expect(groups.federation).toContain('/admin/grading-examiners');
    expect(groups.system).toEqual([
      '/students',
      '/admin/users',
      '/admin/organisations',
      '/admin/belt-catalog',
      '/admin/quotes',
      '/admin/techniques',
      '/admin/patterns',
      '/admin/labels',
      '/admin/feature-flags',
      '/admin/statistics',
      '/admin/audit-log',
      '/admin/system-docs',
    ]);
  });
});

describe('activeItem', () => {
  const groups = buildNavGroups({ ...base, isExaminer: true });

  it('picks the longest matching path', () => {
    expect(activeItem(groups, '/gradings/conditions')).toBe('/gradings/conditions');
    expect(activeItem(groups, '/gradings/abc/edit')).toBe('/gradings');
  });

  it('does not match on a shared prefix of a different page', () => {
    expect(activeItem(groups, '/training-plan')).toBeUndefined();
    expect(activeItem(groups, '/settings')).toBeUndefined();
  });
});
