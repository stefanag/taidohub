import { type AbilityBuilder } from '@casl/ability';
import { Injectable } from '@nestjs/common';

import { AbilityContributor } from '../../infrastructure/ability/ability-contributor.decorator.js';
import {
  type AbilityRuleContributor,
  type AppAbility,
} from '../../infrastructure/ability/ability.types.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';

import { isManagerRole } from './grading-events.rules.js';

/**
 * GradingEvent and GradingEnrolment CASL rules
 * (docs/superpowers/plans/2026-12-08-grading-events.md, phase 1).
 *
 *  - Anonymous: nothing.
 *  - Every signed-in user: `read` GradingEvent, and `create`/`delete`
 *    GradingEnrolment. Which events a user actually sees, and whom they may
 *    enrol or withdraw, depends on the organisation tree (scope, club
 *    membership, instructing or administering an organisation above the
 *    taidoka's), so the service checks it on the concrete event.
 *  - Orgadmins and instructors: `manage` GradingEvent of their own
 *    organisation (`organisationId`), whatever its type.
 *  - Sysadmin: `manage` both subjects.
 */
@AbilityContributor()
@Injectable()
export class GradingEventsAbilityRules implements AbilityRuleContributor {
  contributeTo(builder: AbilityBuilder<AppAbility>, user: AuthenticatedUser | null): void {
    if (!user) return;
    if (user.role === 'sysadmin') {
      builder.can('manage', 'GradingEvent');
      builder.can('manage', 'GradingEnrolment');
      return;
    }
    builder.can('read', 'GradingEvent');
    builder.can(['create', 'delete'], 'GradingEnrolment');
    for (const m of user.memberships) {
      if (isManagerRole(m.role)) {
        builder.can('manage', 'GradingEvent', { organisationId: m.organisationId });
      }
    }
  }
}
