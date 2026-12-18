import { Link, useNavigate } from '@tanstack/react-router';
import {
  CircleHelp,
  EllipsisVertical,
  Info,
  Languages,
  LogOut,
  Settings,
  UserRound,
} from 'lucide-react';
import * as React from 'react';
import { useTranslation } from 'react-i18next';

import { AboutAppDialog } from './AboutAppDialog.js';

import { usePendingProtocolChanges, useRejectedChanges } from '@/entities/grading-protocol';
import { useSession, useSignOut } from '@/features/auth-by-email';
import { StartTourMenuItem, type TourAudience } from '@/features/guided-tour';
import { InstallAppMenuItem } from '@/features/install-app';
import { LOCALE_OPTIONS, type LocaleCode, useChangeLocale } from '@/features/locale-switcher';
import { useFeatureFlag } from '@/shared/lib/feature-flags';
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/shared/ui';

function initialsOf(value: string): string {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

/**
 * Sidebar footer row that shows the signed-in user and opens a dropdown
 * with the user's own things: profile, settings, language, tours, help and
 * sign-out. `audience` decides which role tours are on offer.
 */
export function NavUser({ audience }: { audience: TourAudience }): React.ReactElement | null {
  const { t } = useTranslation();
  const { isMobile, setOpenMobile } = useSidebar();
  const startingTour = React.useRef(false);
  const session = useSession();
  const user = session.data?.user;
  const navigate = useNavigate();
  const signOut = useSignOut();
  const helpEnabled = useFeatureFlag('help');
  const { current: currentLocale, change: changeLocale } = useChangeLocale();
  // Protocol changes not on the server yet are lost at sign-out: ask first.
  const unsent = usePendingProtocolChanges() + useRejectedChanges().length;
  const [confirmSignOut, setConfirmSignOut] = React.useState(false);
  const [aboutOpen, setAboutOpen] = React.useState(false);

  if (!user) return null;

  const displayName = user.name?.trim() || user.email;
  const fallback = initialsOf(displayName);

  const handleSignOut = async () => {
    await signOut();
    void navigate({ to: '/' });
  };

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
              data-tour="user-menu"
            >
              <Avatar className="h-8 w-8 rounded-lg">
                <AvatarImage src={user.image ?? undefined} alt={displayName} />
                <AvatarFallback className="rounded-lg bg-primary-container text-on-primary">
                  {fallback}
                </AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-sm leading-tight">
                {user.name?.trim() ? (
                  <>
                    <span className="truncate font-medium">{user.name.trim()}</span>
                    <span className="truncate text-xs">{user.email}</span>
                  </>
                ) : (
                  <span className="truncate font-medium">{user.email}</span>
                )}
              </div>
              <EllipsisVertical className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            side={isMobile ? 'bottom' : 'right'}
            align="end"
            sideOffset={4}
            onCloseAutoFocus={(event) => {
              // A tour started from the menu has focus in its card; don't pull
              // it back to the menu button.
              if (startingTour.current) {
                event.preventDefault();
                startingTour.current = false;
              }
            }}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                <Avatar className="h-8 w-8 rounded-lg">
                  <AvatarImage src={user.image ?? undefined} alt={displayName} />
                  <AvatarFallback className="rounded-lg">{fallback}</AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">{displayName}</span>
                  <span className="truncate text-xs">{user.email}</span>
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem asChild>
                <Link to="/profile">
                  <UserRound />
                  {t('nav.profile')}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/settings">
                  <Settings />
                  {t('nav.settings')}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <Languages />
                  {t('nav.language')}
                </DropdownMenuSubTrigger>
                <DropdownMenuPortal>
                  <DropdownMenuSubContent>
                    <DropdownMenuRadioGroup
                      value={currentLocale}
                      onValueChange={(value) => changeLocale(value as LocaleCode)}
                    >
                      {LOCALE_OPTIONS.map((opt) => (
                        <DropdownMenuRadioItem key={opt.code} value={opt.code}>
                          {opt.label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuPortal>
              </DropdownMenuSub>
              <StartTourMenuItem
                audience={audience}
                onStart={() => {
                  startingTour.current = true;
                  setOpenMobile(false);
                }}
              />
              <InstallAppMenuItem />
              {helpEnabled ? (
                <DropdownMenuItem asChild>
                  <Link to="/help">
                    <CircleHelp />
                    {t('help.title')}
                  </Link>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem onSelect={() => setAboutOpen(true)} data-testid="about-app-item">
                <Info />
                {t('about.title')}
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => {
                if (unsent > 0) setConfirmSignOut(true);
                else void handleSignOut();
              }}
            >
              <LogOut />
              {t('header.signOut')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <AboutAppDialog open={aboutOpen} onOpenChange={setAboutOpen} />
        <Dialog open={confirmSignOut} onOpenChange={setConfirmSignOut}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('header.unsentTitle')}</DialogTitle>
              <DialogDescription>
                {t('header.unsentDescription', { count: unsent })}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setConfirmSignOut(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => {
                  setConfirmSignOut(false);
                  void handleSignOut();
                }}
              >
                {t('header.signOutAnyway')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
