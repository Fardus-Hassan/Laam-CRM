'use client';

import type { CeoDashboard } from '@laam/types';

import { useAuth } from '@/features/auth/hooks/use-auth';
import { getDashboardChromeForUser } from '@/features/dashboard/config/dashboard-templates';
import { DashboardPageShell } from '@/features/dashboard/components/dashboard-page-shell';

type CeoDashboardViewProps = {
  data: CeoDashboard;
};

export function CeoDashboardView({ data }: CeoDashboardViewProps) {
  const { user } = useAuth();
  const chrome = user ? getDashboardChromeForUser(user) : null;
  const welcome = chrome?.welcomeMessage ?? data.welcomeMessage;
  const subtitle = chrome?.subtitle ?? data.subtitle;

  return (
    <DashboardPageShell
      title={chrome?.title ?? data.title}
      subtitle={
        welcome ? (
          <>
            {welcome}
            {subtitle ? (
              <span className="text-foreground"> · {subtitle}</span>
            ) : null}
          </>
        ) : (
          subtitle
        )
      }
    />
  );
}
