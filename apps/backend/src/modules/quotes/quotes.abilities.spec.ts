import { AbilityBuilder, createMongoAbility } from '@casl/ability';
import { describe, expect, it } from 'vitest';

import { type AppAbility } from '../../infrastructure/ability/ability.types.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';

import { QuotesAbilityRules } from './quotes.abilities.js';

function makeUser(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    id: 'u-1',
    email: 'u@example.com',
    emailVerified: true,
    name: null,
    image: null,
    role: 'user',
    locale: 'en',
    deactivatedAt: null,
    memberships: [],
    ...overrides,
  };
}

function build(user: AuthenticatedUser | null): AppAbility {
  const builder = new AbilityBuilder<AppAbility>(createMongoAbility);
  new QuotesAbilityRules().contributeTo(builder, user);
  return builder.build();
}

const quote = (organisationId: string | null) => ({
  __caslSubjectType__: 'Quote' as const,
  organisationId,
});

describe('QuotesAbilityRules', () => {
  it('gives anonymous callers nothing', () => {
    expect(build(null).can('read', 'Quote')).toBe(false);
  });

  it('lets every signed-in user read, but not manage', () => {
    const ability = build(makeUser({ memberships: [{ organisationId: 'club', role: 'student' }] }));
    expect(ability.can('read', 'Quote')).toBe(true);
    expect(ability.can('manage', 'Quote')).toBe(false);
    expect(ability.can('update', quote('club'))).toBe(false);
  });

  it("lets a club's orgadmins and instructors manage that club's quotes only", () => {
    for (const role of ['orgadmin', 'instructor'] as const) {
      const ability = build(makeUser({ memberships: [{ organisationId: 'club', role }] }));
      expect(ability.can('manage', quote('club'))).toBe(true);
      expect(ability.can('manage', quote('other'))).toBe(false);
      expect(ability.can('manage', quote(null))).toBe(false);
    }
  });

  it('lets sysadmin manage every quote, the system standard quotes included', () => {
    const ability = build(makeUser({ role: 'sysadmin' }));
    expect(ability.can('manage', quote(null))).toBe(true);
    expect(ability.can('manage', quote('club'))).toBe(true);
  });
});
