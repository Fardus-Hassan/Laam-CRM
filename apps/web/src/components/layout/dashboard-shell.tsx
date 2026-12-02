'use client';

import { BulkProgressProvider } from '@/components/bulk-progress/bulk-progress-provider';
import { AppSidebar } from '@/components/layout/app-sidebar';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { GlobalAlertHost } from '@/features/alerts/components/global-alert-host';
import { QuickActionBar } from '@/features/quick-bar/components/quick-action-bar';

export function DashboardShell({ children }: { children: React.ReactNode }) {
  return (
    <BulkProgressProvider>
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0 max-md:overflow-visible md:max-h-svh md:overflow-hidden">
        {/*
          Desktop: sole vertical scrollport (scrollbar flush to screen edge).
          Phone: the document scrolls, so the browser pull-to-refresh can run.
          [&>*]:min-w-0 keeps wide tables from expanding the page width.
        */}
        <div
          data-dashboard-scrollport
          className="custom-scrollbar flex min-h-0 min-w-0 flex-1 flex-col pb-16 max-md:overflow-visible sm:pb-0 md:overflow-x-clip md:overflow-y-auto md:overscroll-y-contain [&>*]:min-w-0"
        >
          {children}
        </div>
        <QuickActionBar />
        <GlobalAlertHost />
      </SidebarInset>
    </SidebarProvider>
    </BulkProgressProvider>
  );
}
