import { AbilityBuilder, createMongoAbility } from '@casl/ability';
import { describe, expect, it } from 'vitest';

import { type AppAbility } from '../../infrastructure/ability/ability.types.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';

import { GradingEventsAbilityRules } from './grading-events.abilities.js';

function abilityFor(user: AuthenticatedUser | null): AppAbility {
  const builder = new AbilityBuilder<AppAbility>(createMongoAbility);
  new GradingEventsAbilityRules().contributeTo(builder, user);
  return builder.build({
    detectSubjectType: (s) => (s as { __caslSubjectType__: string }).__caslSubjectType__ as never,
  });
}

const base: AuthenticatedUser = {
  id: 'u1',
  email: 'u1@example.com',
  emailVerified: true,
  name: null,
  image: null,
  role: 'user',
  locale: 'en',
  deactivatedAt: null,
  memberships: [],
};
const event = (organisationId: string) => ({
  __caslSubjectType__: 'GradingEvent' as const,
  organisationId,
});

describe('GradingEventsAbilityRules', () => {
  it('lets everybody read and start protocols, and change only their own', () => {
    const protocol = (examinerUserId: string | null) => ({
      __caslSubjectType__: 'GradingProtocol' as const,
      examinerUserId,
    });
    const a = abilityFor(base);
    expect(a.can('read', 'GradingProtocol')).toBe(true);
    expect(a.can('create', 'GradingProtocol')).toBe(true);
    expect(a.can('update', protocol('u1'))).toBe(true);
    expect(a.can('update', protocol('u2'))).toBe(false);
    expect(a.can('update', protocol(null))).toBe(false);
    expect(abilityFor({ ...base, role: 'sysadmin' }).can('update', protocol('u2'))).toBe(true);
    expect(abilityFor(null).can('read', 'GradingProtocol')).toBe(false);
  });

  it('gives nothing to anonymous users', () => {
    expect(abilityFor(null).can('read', 'GradingEvent')).toBe(false);
  });

  it('lets every member read events and enrol, but not manage events', () => {
    const a = abilityFor({ ...base, memberships: [{ organisationId: 'club', role: 'student' }] });
    expect(a.can('read', 'GradingEvent')).toBe(true);
    expect(a.can('create', 'GradingEnrolment')).toBe(true);
    expect(a.can('delete', 'GradingEnrolment')).toBe(true);
    expect(a.can('create', 'GradingEvent')).toBe(false);
    expect(a.can('update', event('club'))).toBe(false);
  });

  it('lets orgadmins and instructors manage their own organisation’s events only', () => {
    for (const role of ['orgadmin', 'instructor'] as const) {
      const a = abilityFor({ ...base, memberships: [{ organisationId: 'club', role }] });
      expect(a.can('create', 'GradingEvent')).toBe(true);
      expect(a.can('update', event('club'))).toBe(true);
      expect(a.can('delete', event('club'))).toBe(true);
      expect(a.can('update', event('other'))).toBe(false);
    }
  });

  it('lets orgadmins, not instructors, keep their organisation’s examiner register', () => {
    const examiner = (organisationId: string) => ({
      __caslSubjectType__: 'GradingExaminer' as const,
      organisationId,
    });
    const admin = abilityFor({
      ...base,
      memberships: [{ organisationId: 'se', role: 'orgadmin' }],
    });
    expect(admin.can('create', examiner('se'))).toBe(true);
    expect(admin.can('delete', examiner('se'))).toBe(true);
    expect(admin.can('create', examiner('fi'))).toBe(false);
    const results = (organisationId: string) => ({
      __caslSubjectType__: 'GradingResult' as const,
      organisationId,
    });
    expect(admin.can('read', results('se'))).toBe(true);
    expect(admin.can('read', results('fi'))).toBe(false);
    const instructor = abilityFor({
      ...base,
      memberships: [{ organisationId: 'se', role: 'instructor' }],
    });
    expect(instructor.can('create', examiner('se'))).toBe(false);
    expect(instructor.can('read', 'GradingResult')).toBe(false);
    // Everyone reads their own appointments and may try to report a result.
    expect(instructor.can('read', 'GradingExaminer')).toBe(true);
    expect(instructor.can('update', 'GradingEnrolment')).toBe(true);
    // Who may resolve a condition is checked on the row.
    expect(instructor.can('update', 'GradingCondition')).toBe(true);
    expect(instructor.can('delete', 'GradingCondition')).toBe(false);
  });

  it('lets a sysadmin manage everything', () => {
    const a = abilityFor({ ...base, role: 'sysadmin' });
    expect(a.can('update', event('any'))).toBe(true);
    expect(a.can('manage', 'GradingEnrolment')).toBe(true);
    expect(a.can('manage', 'GradingExaminer')).toBe(true);
  });
});
