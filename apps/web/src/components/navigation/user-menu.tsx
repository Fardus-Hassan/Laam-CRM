'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Bell,
  Building2,
  ChevronsUpDown,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Settings,
  Shield,
  UserRound,
} from 'lucide-react';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import {
  DEMO_DASHBOARD_VIEWS,
  isDemoDashboardViewActive,
} from '@/features/dashboard/config/demo-dashboard-views';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';

function getInitials(name: string) {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function UserAvatar({
  name,
  avatarUrl,
  className,
  fallbackClassName,
  imageClassName,
}: {
  name: string;
  avatarUrl?: string | null;
  className?: string;
  fallbackClassName?: string;
  imageClassName?: string;
}) {
  const initials = getInitials(name);
  return (
    <Avatar className={className}>
      {avatarUrl ? (
        <AvatarImage src={avatarUrl} alt={name} className={imageClassName} />
      ) : null}
      <AvatarFallback className={fallbackClassName}>{initials}</AvatarFallback>
    </Avatar>
  );
}

function UserMenuDropdownContent() {
  const { user, roleLabel, organization, logout, switchRole, canSwitchRole } = useAuth();
  const { can } = usePermissions();

  if (!user) {
    return null;
  }

  const showDashboard = can('dashboard.view');
  const showNotifications = can('notifications.view');
  const showSettings = can('settings.view');
  const showBrand = can(['brand.view', 'brand.manage', 'settings.manage']);
  const showBilling = can(['billing.view', 'billing.manage']);

  return (
    <>
      <DropdownMenuItem asChild className="p-0 font-normal">
        <Link
          href="/dashboard/profile"
          className="flex items-center gap-2 px-2 py-1.5 text-left text-sm"
          title="View my profile"
        >
          <UserAvatar
            name={user.name}
            avatarUrl={user.avatarUrl}
            className="size-8"
          />
          <div className="grid min-w-0 flex-1 text-left text-sm leading-tight">
            <span className="truncate font-medium">{user.name}</span>
            <span className="truncate text-xs text-muted-foreground">{user.email}</span>
            {roleLabel ? (
              <span className="mt-0.5 truncate text-[11px] font-medium text-primary">
                {roleLabel}
              </span>
            ) : null}
          </div>
        </Link>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuItem asChild>
          <Link href="/dashboard/profile">
            <UserRound />
            My profile
          </Link>
        </DropdownMenuItem>
        {showDashboard ? (
          <DropdownMenuItem asChild>
            <Link href="/dashboard">
              <LayoutDashboard />
              Dashboard
            </Link>
          </DropdownMenuItem>
        ) : null}
        {showNotifications ? (
          <DropdownMenuItem asChild>
            <Link href="/dashboard/notifications">
              <Bell />
              Notifications
            </Link>
          </DropdownMenuItem>
        ) : null}
        {/* Own password — always available; page gates admin-only OTP inbox. */}
        <DropdownMenuItem asChild>
          <Link href="/dashboard/settings/security">
            <Shield />
            Security & password
          </Link>
        </DropdownMenuItem>
        {showSettings ? (
          <DropdownMenuItem asChild>
            <Link href="/dashboard/settings">
              <Settings />
              Account & settings
            </Link>
          </DropdownMenuItem>
        ) : null}
        {showBrand ? (
          <DropdownMenuItem asChild>
            <Link href="/dashboard/settings/brand">
              <Building2 />
              {organization?.name ? `${organization.name} brand` : 'Organization brand'}
            </Link>
          </DropdownMenuItem>
        ) : null}
        {showBilling ? (
          <DropdownMenuItem asChild>
            <Link href="/dashboard/billing">
              <CreditCard />
              Billing
            </Link>
          </DropdownMenuItem>
        ) : null}
        {canSwitchRole ? (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Switch dashboard (demo)</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              {DEMO_DASHBOARD_VIEWS.map((view) => (
                <DropdownMenuItem
                  key={view.id}
                  onClick={() => void switchRole(view.role)}
                  className={
                    isDemoDashboardViewActive(view, user.role)
                      ? 'bg-accent font-medium'
                      : undefined
                  }
                >
                  {view.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ) : null}
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={() => void logout()}>
        <LogOut />
        Log out
      </DropdownMenuItem>
    </>
  );
}

const TopBarUserTrigger = React.forwardRef<
  HTMLButtonElement,
  {
    name: string;
    avatarUrl?: string | null;
    roleLabel: string | null;
  }
>(function TopBarUserTrigger({ name, avatarUrl, roleLabel, ...props }, ref) {
  return (
    <Button
      ref={ref}
      variant="ghost"
      className="h-auto max-w-[220px] gap-2 rounded-lg px-1 py-1 sm:px-2 sm:py-1.5"
      {...props}
    >
      <UserAvatar
        name={name}
        avatarUrl={avatarUrl}
        className="size-8 shrink-0 sm:size-9"
        fallbackClassName="bg-primary text-xs text-primary-foreground"
      />
      <div className="hidden min-w-0 text-left sm:grid">
        <span className="truncate text-sm font-semibold">{name}</span>
        <span className="truncate text-xs text-sidebar-foreground/70">{roleLabel}</span>
      </div>
      <ChevronsUpDown className="hidden size-4 shrink-0 text-sidebar-foreground/70 sm:block" />
    </Button>
  );
});

const SidebarUserTrigger = React.forwardRef<
  HTMLButtonElement,
  {
    name: string;
    avatarUrl?: string | null;
    roleLabel: string | null;
  }
>(function SidebarUserTrigger({ name, avatarUrl, roleLabel, ...props }, ref) {
  const { state } = useSidebar();
  const isCollapsed = state === 'collapsed';

  return (
    <SidebarMenuButton
      ref={ref}
      size="lg"
      className="rounded-lg text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
      {...props}
    >
      <UserAvatar
        name={name}
        avatarUrl={avatarUrl}
        className="size-9 shrink-0 rounded-full border border-sidebar-border"
        fallbackClassName="rounded-full bg-sidebar-primary text-xs text-sidebar-primary-foreground"
        imageClassName="rounded-full object-cover"
      />
      {!isCollapsed ? (
        <>
          <div className="grid min-w-0 flex-1 text-left text-sm leading-tight">
            <span className="truncate font-medium">{name}</span>
            <span className="truncate text-xs opacity-80">{roleLabel}</span>
          </div>
          <ChevronsUpDown className="ml-auto size-4 shrink-0 opacity-70" />
        </>
      ) : null}
    </SidebarMenuButton>
  );
});

export function TopBarUser() {
  const { user, roleLabel } = useAuth();

  if (!user) {
    return null;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <TopBarUserTrigger
          name={user.name}
          avatarUrl={user.avatarUrl}
          roleLabel={roleLabel}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-60 rounded-lg">
        <UserMenuDropdownContent />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function SidebarUser() {
  const { isMobile } = useSidebar();
  const { user, roleLabel } = useAuth();

  if (!user) {
    return null;
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <SidebarUserTrigger
              name={user.name}
              avatarUrl={user.avatarUrl}
              roleLabel={roleLabel}
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="z-50 min-w-60 rounded-lg"
            side={isMobile ? 'bottom' : 'right'}
            align="end"
            sideOffset={8}
          >
            <UserMenuDropdownContent />
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
