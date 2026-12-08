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
 * GradingEvent, GradingEnrolment and GradingExaminer CASL rules
 * (docs/superpowers/plans/2026-12-08-grading-events.md, phases 1 and 2).
 *
 *  - Anonymous: nothing.
 *  - Every signed-in user: `read` GradingEvent; `create`/`delete`/`update`
 *    GradingEnrolment (enrol, withdraw, report a result); `read`
 *    GradingExaminer (their own appointments). Which events a user actually
 *    sees, whom they may enrol or withdraw, and whose result they may report
 *    (an examiner of the event, whose appointment covers it and whose cap
 *    reaches the rank) depends on the organisation tree and the examiner
 *    register, so the service checks it on the concrete rows.
 *  - Orgadmins and instructors: `manage` GradingEvent of their own
 *    organisation (`organisationId`), whatever its type.
 *  - Orgadmins: `manage` GradingExaminer of their own organisation; the
 *    service accepts only national and international federations.
 *  - Sysadmin: `manage` all three subjects.
 */
@AbilityContributor()
@Injectable()
export class GradingEventsAbilityRules implements AbilityRuleContributor {
  contributeTo(builder: AbilityBuilder<AppAbility>, user: AuthenticatedUser | null): void {
    if (!user) return;
    if (user.role === 'sysadmin') {
      builder.can('manage', 'GradingEvent');
      builder.can('manage', 'GradingEnrolment');
      builder.can('manage', 'GradingExaminer');
      return;
    }
    builder.can('read', 'GradingEvent');
    builder.can(['create', 'delete', 'update'], 'GradingEnrolment');
    builder.can('read', 'GradingExaminer');
    for (const m of user.memberships) {
      if (isManagerRole(m.role)) {
        builder.can('manage', 'GradingEvent', { organisationId: m.organisationId });
      }
      if (m.role === 'orgadmin') {
        builder.can('manage', 'GradingExaminer', { organisationId: m.organisationId });
      }
    }
  }
}
