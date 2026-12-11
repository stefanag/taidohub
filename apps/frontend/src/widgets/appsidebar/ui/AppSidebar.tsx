import { Link, useRouterState } from '@tanstack/react-router';
import * as React from 'react';
import { useContext } from 'react';
import { useTranslation } from 'react-i18next';

import { activeItem, buildNavGroups } from '../lib/nav-groups.js';

import { NavUser } from './NavUser.js';

import { useMyExaminerAppointmentsQuery } from '@/entities/grading-event';
import { useMyMembershipsQuery } from '@/entities/me';
import { AbilityContext } from '@/shared/lib/casl';
import { useFeatureFlag } from '@/shared/lib/feature-flags';
import {
  Logo,
  LogoMark,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from '@/shared/ui';

/**
 * The app's left-hand navigation: one group per role the user holds (see
 * `buildNavGroups`), and the user menu with profile, settings, language and
 * sign-out at the bottom.
 */
export function AppSidebar(): React.ReactElement {
  const { t } = useTranslation();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const ability = useContext(AbilityContext);
  const trainingLog = useFeatureFlag('training-log');
  const selfTest = useFeatureFlag('self-test');
  const gradings = useFeatureFlag('grading-events');
  const { data: appointments = [] } = useMyExaminerAppointmentsQuery({ enabled: gradings });
  // Org-scoped roles come from /api/me/memberships; the session carries only
  // the global role (sysadmin), which the CASL ability models as `manage all`.
  const { data: memberships = [] } = useMyMembershipsQuery();

  const groups = buildNavGroups({
    isSysadmin: ability?.can('manage', 'all') === true,
    isInstructor: memberships.some((m) => m.role === 'instructor'),
    isExaminer: appointments.length > 0,
    isClubAdmin: memberships.some((m) => m.role === 'orgadmin' && m.organisationType === 'club'),
    isFederationAdmin: memberships.some(
      (m) => m.role === 'orgadmin' && m.organisationType !== 'club',
    ),
    flags: { trainingLog, selfTest, gradings },
  });
  const active = activeItem(groups, pathname);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-4 py-3">
        <Logo className="h-8 w-auto group-data-[collapsible=icon]:hidden" />
        <LogoMark className="hidden size-6 group-data-[collapsible=icon]:block" />
      </SidebarHeader>

      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup
            key={group.key}
            data-testid={`nav-group-${group.key}`}
            data-tour={`nav-${group.key}`}
          >
            <SidebarGroupLabel>{t(group.labelKey)}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton asChild isActive={item.to === active}>
                      <Link to={item.to}>
                        <item.icon />
                        <span>{t(item.labelKey)}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <NavUser />
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
