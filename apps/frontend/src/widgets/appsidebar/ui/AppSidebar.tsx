import { Link, useRouterState } from '@tanstack/react-router';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { activeItem, buildNavGroups } from '../lib/nav-groups.js';
import { useNavContext } from '../model/use-nav-context.js';

import { NavUser } from './NavUser.js';
import { VersionLine } from './VersionLine.js';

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
  const context = useNavContext();
  const groups = buildNavGroups(context);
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
        <NavUser audience={context} />
        <VersionLine className="group-data-[collapsible=icon]:hidden" />
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
