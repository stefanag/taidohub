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

  it('lets a sysadmin manage everything', () => {
    const a = abilityFor({ ...base, role: 'sysadmin' });
    expect(a.can('update', event('any'))).toBe(true);
    expect(a.can('manage', 'GradingEnrolment')).toBe(true);
  });
});
