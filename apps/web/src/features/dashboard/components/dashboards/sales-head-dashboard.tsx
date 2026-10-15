'use client';

import type { SalesHeadDashboard } from '@laam/types';

import { useAuth } from '@/features/auth/hooks/use-auth';
import { getDashboardChromeForUser } from '@/features/dashboard/config/dashboard-templates';
import { DashboardPageShell } from '@/features/dashboard/components/dashboard-page-shell';

type SalesHeadDashboardViewProps = {
  data: SalesHeadDashboard;
};

export function SalesHeadDashboardView({ data }: SalesHeadDashboardViewProps) {
  const { user } = useAuth();
  const chrome = user ? getDashboardChromeForUser(user) : null;
  const welcome = chrome?.welcomeMessage;
  const subtitle = chrome?.subtitle ?? data.subtitle;

  return (
    <DashboardPageShell
      title={chrome?.title ?? data.title}
      subtitle={
        welcome || subtitle ? (
          <>
            {welcome ?? null}
            {welcome && subtitle ? ' · ' : null}
            {subtitle ? (
              <span className={welcome ? 'text-foreground' : undefined}>
                {subtitle}
              </span>
            ) : null}
          </>
        ) : null
      }
    />
  );
}
