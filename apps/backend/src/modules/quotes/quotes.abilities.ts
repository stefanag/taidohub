import { type AbilityBuilder } from '@casl/ability';
import { Injectable } from '@nestjs/common';

import { AbilityContributor } from '../../infrastructure/ability/ability-contributor.decorator.js';
import {
  type AbilityRuleContributor,
  type AppAbility,
} from '../../infrastructure/ability/ability.types.js';
import { type AuthenticatedUser } from '../../infrastructure/auth/auth.types.js';

/**
 * Quote CASL rules (docs/superpowers/plans/2026-12-16-dashboard-and-quotes.md,
 * decisions 1 and 2).
 *
 *  - Anonymous: nothing.
 *  - Every authenticated user: `read` (the dashboard's random quote; the
 *    service picks it from the user's own club or the system quotes, so no
 *    row condition is needed).
 *  - `orgadmin` and `instructor` of an organisation: `manage` that
 *    organisation's quotes (`organisationId` matches). The service also
 *    requires the organisation to be a club.
 *  - `sysadmin`: `manage` every quote, the system standard quotes
 *    (`organisationId` null) included. No one else manages those.
 */
@AbilityContributor()
@Injectable()
export class QuotesAbilityRules implements AbilityRuleContributor {
  contributeTo(builder: AbilityBuilder<AppAbility>, user: AuthenticatedUser | null): void {
    if (!user) return;
    builder.can('read', 'Quote');
    if (user.role === 'sysadmin') {
      builder.can('manage', 'Quote');
      return;
    }
    for (const m of user.memberships) {
      if (m.role === 'orgadmin' || m.role === 'instructor') {
        builder.can('manage', 'Quote', { organisationId: m.organisationId });
      }
    }
  }
}
