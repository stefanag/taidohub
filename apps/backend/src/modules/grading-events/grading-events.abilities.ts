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
 * GradingEvent, GradingEnrolment, GradingExaminer, GradingCondition and
 * GradingResult CASL rules (docs/superpowers/plans/2026-12-08-grading-events.md,
 * phases 1–4).
 *
 *  - Anonymous: nothing.
 *  - Every signed-in user: `read` GradingEvent; `create`/`delete`/`update`
 *    GradingEnrolment (enrol, withdraw, report a result); `read`
 *    GradingExaminer (their own appointments); `read`/`update` GradingCondition
 *    (list the conditions they follow up or their own, resolve one). Which
 *    events a user actually sees, whom they may enrol or withdraw, and whose
 *    result or condition they may report or resolve (an examiner of the
 *    event, whose appointment covers it and whose cap reaches the rank)
 *    depends on the organisation tree and the examiner register, so the
 *    service checks it on the concrete rows.
 *  - Orgadmins and instructors: `manage` GradingEvent of their own
 *    organisation (`organisationId`), whatever its type.
 *  - Orgadmins: `manage` GradingExaminer of their own organisation; the
 *    service accepts only national and international federations.
 *  - Orgadmins: `read` GradingResult (the federation report) of their own
 *    organisation; the service lets that cover the organisations below it.
 *  - Sysadmin: `manage` all five subjects.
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
      builder.can('manage', 'GradingCondition');
      builder.can('manage', 'GradingResult');
      return;
    }
    builder.can('read', 'GradingEvent');
    builder.can(['create', 'delete', 'update'], 'GradingEnrolment');
    builder.can('read', 'GradingExaminer');
    builder.can(['read', 'update'], 'GradingCondition');
    for (const m of user.memberships) {
      if (isManagerRole(m.role)) {
        builder.can('manage', 'GradingEvent', { organisationId: m.organisationId });
      }
      if (m.role === 'orgadmin') {
        builder.can('manage', 'GradingExaminer', { organisationId: m.organisationId });
        builder.can('read', 'GradingResult', { organisationId: m.organisationId });
      }
    }
  }
}
