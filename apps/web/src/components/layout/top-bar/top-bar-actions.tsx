'use client';

import { Can } from '@/components/auth/can';
import { CreateOrderButton } from '@/components/layout/top-bar/create-order-button';
import { FullscreenToggle } from '@/components/layout/top-bar/fullscreen-toggle';
import { NotificationBell } from '@/components/layout/top-bar/notification-bell';
import { PresenceHeartbeat } from '@/features/presence/components/presence-heartbeat';
import { PresenceMenu } from '@/features/presence/components/presence-menu';
import { PageRefreshButton } from '@/components/layout/top-bar/page-refresh-button';
import { TopBarMobileMore } from '@/components/layout/top-bar/top-bar-mobile-more';
import { TopBarUser } from '@/components/layout/top-bar/top-bar-user';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { OrderRealtimeBridge } from '@/features/orders/components/order-realtime-bridge';
import { CourierTrackingDialogHost } from '@/features/orders/components/shared/courier-tracking-dialog';

export function TopBarActions() {
  return (
    <div className="flex shrink-0 items-center gap-1 sm:gap-1.5 md:gap-2">
      <OrderRealtimeBridge />
      <PresenceHeartbeat />
      <CourierTrackingDialogHost />
      <div className="hidden md:contents">
        <CreateOrderButton />
      </div>
      {/* Desktop: individual utility buttons */}
      <div className="hidden items-center gap-1.5 md:flex md:gap-2">
        <PageRefreshButton />
        <Can permission={['attendance.view', 'attendance.manage', 'settings.manage']}>
          <PresenceMenu />
        </Can>
        <Can permission="notifications.view">
          <NotificationBell />
        </Can>
        <FullscreenToggle />
        <ThemeToggle variant="ghost" />
      </div>
      {/* Mobile: bell + overflow (refresh, theme, fullscreen) */}
      <div className="flex items-center gap-1 md:hidden">
        <Can permission={['attendance.view', 'attendance.manage', 'settings.manage']}>
          <PresenceMenu className="size-8 rounded-lg" />
        </Can>
        <Can permission="notifications.view">
          <NotificationBell className="size-8 rounded-lg" />
        </Can>
        <TopBarMobileMore />
      </div>
      <TopBarUser />
    </div>
  );
}
